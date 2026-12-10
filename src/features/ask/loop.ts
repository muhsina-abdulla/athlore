// One question, answered: the model asks for tools, the app runs them locally, and the
// final answer comes from a separate JSON-mode call (Groq can't combine JSON output with
// tools). Pure apart from the injected `call` and `db`, so it is testable.
import type {
  AskRequest,
  AskResponse,
  AskStatus,
  ChatMessage,
} from '../../../supabase/functions/ask/core';

import { fallbackAnswer, parseAnswer, type AnswerBlock } from './answer';
import { FORMAT_REMINDER, systemPrompt, TOOLS } from './prompt';
import { Refs, runTool, type AskDb } from './tools';

// What the client sees for each call. 'offline' never comes from the server.
export type CallResult =
  | { status: 'ok'; response: AskResponse }
  | { status: Exclude<AskStatus, 'ok'> | 'offline'; response: Partial<AskResponse> };

export type AskOutcome =
  | { kind: 'answer'; blocks: AnswerBlock[]; response: AskResponse }
  | { kind: 'status'; status: Exclude<AskStatus, 'ok'> | 'offline'; response: Partial<AskResponse> };

export type HistoryTurn = { role: 'user' | 'assistant'; text: string };

const MAX_ROUNDS = 3;
const MAX_CALLS_PER_ROUND = 3;
const CONTEXT_TURNS = 4;
const CONTEXT_CHARS = 600;
// All tool results of one question together (~3k tokens). Every call re-sends them, and the
// free tier allows 8,000 tokens a minute, so 9 full results (~13k tokens) could never go through.
const MAX_TOOL_CHARS = 11_000;
const BUDGET_SPENT = '{"error":"Lookup budget for this question is used up. Answer with what you have."}';

export async function runAsk(opts: {
  question: string;
  history: HistoryTurn[];
  db: AskDb;
  today: string;
  call: (req: AskRequest) => Promise<CallResult>;
}): Promise<AskOutcome> {
  const refs = new Refs();
  const ctx = { db: opts.db, today: opts.today, refs };
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt(opts.today) },
    // A little earlier conversation, as plain text, so follow-ups make sense.
    ...opts.history.slice(-CONTEXT_TURNS).map(
      (t): ChatMessage => ({ role: t.role, content: t.text.slice(0, CONTEXT_CHARS) }),
    ),
    { role: 'user', content: opts.question },
  ];
  const resolve = (id: string) => refs.resolve(id);
  let last: AskResponse | null = null;
  let draft: string | null = null;
  let toolChars = 0;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const res = await opts.call({ messages, tools: TOOLS });
    if (res.status !== 'ok') return { kind: 'status', status: res.status, response: res.response };
    last = res.response;
    const msg = res.response.message;
    const calls = msg?.tool_calls ?? [];
    if (calls.length === 0) {
      draft = msg?.content ?? null;
      // The model usually answers in the required format straight away.
      const direct = parseAnswer(draft, resolve);
      if (direct) return { kind: 'answer', blocks: direct, response: res.response };
      break;
    }
    messages.push({ role: 'assistant', content: msg?.content ?? null, tool_calls: calls });
    for (const c of calls.slice(0, MAX_CALLS_PER_ROUND)) {
      const result = runTool(c.function.name, c.function.arguments, ctx);
      const fits = toolChars + result.length <= MAX_TOOL_CHARS;
      if (fits) toolChars += result.length;
      messages.push({ role: 'tool', tool_call_id: c.id, content: fits ? result : BUDGET_SPENT });
    }
    // A call the model made beyond the cap still needs a reply.
    for (const c of calls.slice(MAX_CALLS_PER_ROUND)) {
      messages.push({ role: 'tool', tool_call_id: c.id, content: '{"error":"Too many calls at once"}' });
    }
  }

  // The final answer: its own call, no tools, JSON mode.
  const finalMessages: ChatMessage[] = [...messages];
  if (draft) finalMessages.push({ role: 'assistant', content: draft });
  finalMessages.push({ role: 'user', content: FORMAT_REMINDER });
  // Tool-call turns are kept, so the reminder must be the last (user) message; the server
  // only pre-checks a user message, and this one is short and on-topic by construction.
  const res = await opts.call({ messages: finalMessages, json: true });
  if (res.status !== 'ok') return { kind: 'status', status: res.status, response: res.response };
  last = res.response;
  const raw = res.response.message?.content ?? null;
  const blocks = parseAnswer(raw, resolve) ?? fallbackAnswer(raw) ?? fallbackAnswer(draft);
  if (!blocks) {
    return {
      kind: 'answer',
      blocks: [{ label: 'note', text: "I couldn't put an answer together. Try asking again.", sessionIds: [] }],
      response: last,
    };
  }
  return { kind: 'answer', blocks, response: last };
}
