// The logic of the "ask" Edge Function, with no Deno or network code of its own: the sign-in
// check, the clock, the usage store and fetch are all passed in (see index.ts), so it can be
// tested in plain Node. It also has no imports, so the app can import its types.
//
// Privacy: nothing here logs or stores what the athlete wrote. Logs carry only a status,
// token counts and timings. The usage table keeps counts, never text.

export type AskStatus =
  | 'ok'
  | 'not_signed_in'
  | 'daily_limit'
  | 'busy'
  | 'provider_down'
  | 'blocked_off_topic'
  | 'bad_request'
  | 'not_configured';

export type ToolCall = {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
};

export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };

export type ToolDefinition = {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

export type AskRequest = {
  messages: ChatMessage[];
  tools?: ToolDefinition[];
  // true: the final answer. No tools, and the model must reply with one JSON object.
  json?: boolean;
};

export type AskResponse = {
  status: AskStatus;
  // The model's reply when status is 'ok'.
  message?: { content: string | null; tool_calls?: ToolCall[] };
  model?: string;
  // True when the smaller fallback model answered.
  lighter?: boolean;
  // When a daily limit ends (ISO, midnight UTC).
  resetAt?: string;
  retryAfterSeconds?: number;
  usage?: { usedToday: number; dailyBudget: number };
  // Why a request was blocked: only a reason code, never text.
  reason?: 'too_long' | 'off_topic';
};

export type Usage = { tokens: number; requests: number };

export type AskDeps = {
  // The user id for a valid sign-in token, or null.
  verifyUser: (jwt: string) => Promise<string | null>;
  getUsage: (userId: string, day: string) => Promise<Usage>;
  addUsage: (userId: string, day: string, tokens: number) => Promise<Usage>;
  fetch: typeof fetch;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
  // Status codes and counts only. See the privacy note above.
  log: (event: string, data: Record<string, string | number | boolean>) => void;
  config: {
    apiKey: string | undefined;
    primaryModel: string;
    fallbackModel: string;
    dailyBudget: number;
  };
};

export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
export const DEFAULT_PRIMARY_MODEL = 'openai/gpt-oss-120b';
export const DEFAULT_FALLBACK_MODEL = 'openai/gpt-oss-20b';
// The free allowance is 200k tokens a day; one athlete may use all of it.
export const DEFAULT_DAILY_BUDGET = 200_000;

export const LIMITS = {
  maxUserChars: 1200,
  maxMessages: 40,
  maxMessageChars: 20_000,
  maxTotalChars: 60_000,
  maxTools: 12,
  maxOutputTokens: 1500,
  // A rate-limit wait up to this long is waited out once; longer is reported as busy.
  maxWaitSeconds: 12,
  defaultRetrySeconds: 8,
};

// ---------- scope pre-check ----------

// Obviously unrelated requests, refused before any model call (saves the free quota).
const OFF_TOPIC =
  /\b(recipe for (a |an )?(cake|cookies?|pasta|pizza|curry|bread)|cake|poem|lyrics|essay|homework|python|javascript|typescript|sql query|write (me )?(a |an )?(code|script|story|poem|email|essay|cover letter)|stock price|stocks?|bitcoin|crypto|election|president|prime minister|weather|movie|netflix|translate|capital of|joke|horoscope|lottery)\b/i;

// Words that make a request on-topic even if it also looks off-topic ("protein pancake
// recipe"). Generous on purpose: the model's own system prompt does the real scoping.
const ON_TOPIC =
  /\b(train\w*|workouts?|gym|lift\w*|sessions?|spar\w*|grappl\w*|bjj|jiu|box\w*|kick\w*|mma|muay|wrestl\w*|judo|coach\w*|technique\w*|drills?|rounds?|roll\w*|cardio|strength|muscles?|injur\w*|pain\w*|sore\w*|recover\w*|rest|sleep\w*|diet|protein|nutrition|eat\w*|meals?|calories|hydrat\w*|stretch\w*|mobility|warm\w*|weights?|kg|reps?|sets?|goals?|milestones?|progress\w*|rating|mood|motivat\w*|confiden\w*|nervous|fear|fights?|fighting|compet\w*|belt|athlore|history|app|fitness|exercises?|conditioning)\b/i;

export function precheck(messages: ChatMessage[]): 'too_long' | 'off_topic' | null {
  const last = messages[messages.length - 1];
  // Only a fresh question is checked, not the tool results of a running answer.
  if (!last || last.role !== 'user') return null;
  if (last.content.length > LIMITS.maxUserChars) return 'too_long';
  if (OFF_TOPIC.test(last.content) && !ON_TOPIC.test(last.content)) return 'off_topic';
  return null;
}

// ---------- request validation ----------

const ROLES = new Set(['system', 'user', 'assistant', 'tool']);

export function parseRequest(body: unknown): AskRequest | null {
  if (typeof body !== 'object' || body === null) return null;
  const b = body as { messages?: unknown; tools?: unknown; json?: unknown };
  if (!Array.isArray(b.messages) || b.messages.length === 0) return null;
  if (b.messages.length > LIMITS.maxMessages) return null;
  let total = 0;
  for (const m of b.messages as unknown[]) {
    if (typeof m !== 'object' || m === null) return null;
    const msg = m as { role?: unknown; content?: unknown; tool_calls?: unknown };
    if (typeof msg.role !== 'string' || !ROLES.has(msg.role)) return null;
    const content = msg.content ?? null;
    if (content !== null && typeof content !== 'string') return null;
    if (msg.role !== 'assistant' && content === null) return null;
    if (msg.role !== 'assistant' && msg.tool_calls !== undefined) return null;
    if (content !== null && content.length > LIMITS.maxMessageChars) return null;
    total += content?.length ?? 0;
  }
  if (total > LIMITS.maxTotalChars) return null;
  if (b.tools !== undefined) {
    if (!Array.isArray(b.tools) || b.tools.length > LIMITS.maxTools) return null;
    for (const t of b.tools as unknown[]) {
      const fn = (t as { function?: { name?: unknown } } | null)?.function;
      if (typeof fn?.name !== 'string') return null;
    }
  }
  if (b.json !== undefined && typeof b.json !== 'boolean') return null;
  return {
    messages: b.messages as ChatMessage[],
    tools: b.tools as ToolDefinition[] | undefined,
    json: b.json as boolean | undefined,
  };
}

// ---------- time ----------

export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

// The next midnight UTC, when the daily budget resets.
export function nextResetAt(now: Date): string {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  ).toISOString();
}

// ---------- the provider call ----------

type ProviderOutcome =
  | { kind: 'ok'; message: NonNullable<AskResponse['message']>; tokens: number }
  | { kind: 'daily_limit' }
  | { kind: 'busy'; retryAfterSeconds: number }
  | { kind: 'down'; httpStatus: number };

function retryAfterOf(res: Response): number {
  const raw = Number(res.headers.get('retry-after'));
  return Number.isFinite(raw) && raw > 0 ? Math.ceil(raw) : LIMITS.defaultRetrySeconds;
}

// Groq's 429 body says which limit was hit ("tokens per day (TPD)" or "per minute").
async function isDailyLimit(res: Response): Promise<boolean> {
  try {
    const body = (await res.clone().json()) as { error?: { message?: string } };
    return /per day|\bTPD\b|\bRPD\b/i.test(body.error?.message ?? '');
  } catch {
    return false;
  }
}

async function callProvider(
  deps: AskDeps,
  req: AskRequest,
  model: string,
): Promise<ProviderOutcome> {
  const payload: Record<string, unknown> = {
    model,
    messages: req.messages,
    max_completion_tokens: LIMITS.maxOutputTokens,
    // Less thinking means fewer tokens against the per-minute limit.
    reasoning_effort: 'low',
    temperature: 0.3,
  };
  if (req.json) {
    // Groq can't combine JSON output with tools, so the final answer is its own call.
    payload.response_format = { type: 'json_object' };
  } else if (req.tools && req.tools.length > 0) {
    payload.tools = req.tools;
    payload.tool_choice = 'auto';
  }

  const send = () =>
    deps.fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${deps.config.apiKey}`,
      },
      body: JSON.stringify(payload),
    });

  let res: Response;
  try {
    res = await send();
    if (res.status === 429 && !(await isDailyLimit(res))) {
      const wait = retryAfterOf(res);
      if (wait > LIMITS.maxWaitSeconds) return { kind: 'busy', retryAfterSeconds: wait };
      await deps.sleep(wait * 1000);
      res = await send();
    }
  } catch {
    return { kind: 'down', httpStatus: 0 };
  }

  if (res.status === 429) {
    if (await isDailyLimit(res)) return { kind: 'daily_limit' };
    return { kind: 'busy', retryAfterSeconds: retryAfterOf(res) };
  }
  if (!res.ok) return { kind: 'down', httpStatus: res.status };

  try {
    const data = (await res.json()) as {
      choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[];
      usage?: { total_tokens?: number };
    };
    const message = data.choices?.[0]?.message;
    if (!message) return { kind: 'down', httpStatus: res.status };
    return {
      kind: 'ok',
      message: { content: message.content ?? null, tool_calls: message.tool_calls },
      tokens: data.usage?.total_tokens ?? 0,
    };
  } catch {
    return { kind: 'down', httpStatus: res.status };
  }
}

// ---------- the whole request ----------

export type HttpResult = { httpStatus: number; body: AskResponse };

const respond = (body: AskResponse, httpStatus = 200): HttpResult => ({ httpStatus, body });

export async function handleAsk(
  input: { authorization: string | null; body: unknown },
  deps: AskDeps,
): Promise<HttpResult> {
  const started = deps.now().getTime();
  const done = (result: HttpResult, extra: Record<string, string | number | boolean> = {}) => {
    deps.log('ask', {
      status: result.body.status,
      ms: deps.now().getTime() - started,
      ...extra,
    });
    return result;
  };

  // 1. Who is asking? No sign-in, no model call.
  const jwt = /^Bearer\s+(.+)$/i.exec(input.authorization ?? '')?.[1];
  const userId = jwt ? await deps.verifyUser(jwt) : null;
  if (!userId) return done(respond({ status: 'not_signed_in' }, 401));

  // 2. Is the request well formed, and is it in scope?
  const req = parseRequest(input.body);
  if (!req) return done(respond({ status: 'bad_request' }, 400));
  const blocked = precheck(req.messages);
  if (blocked) {
    return done(respond({ status: 'blocked_off_topic', reason: blocked }), { reason: blocked });
  }

  if (!deps.config.apiKey) return done(respond({ status: 'not_configured' }, 503));

  // 3. Is there budget left today?
  const now = deps.now();
  const day = utcDay(now);
  const budget = deps.config.dailyBudget;
  const before = await deps.getUsage(userId, day);
  if (before.tokens >= budget) {
    return done(
      respond({
        status: 'daily_limit',
        resetAt: nextResetAt(now),
        usage: { usedToday: before.tokens, dailyBudget: budget },
      }),
    );
  }

  // 4. Ask the provider. The smaller model takes over if the main one's daily limit is hit.
  let model = deps.config.primaryModel;
  let outcome = await callProvider(deps, req, model);
  if (outcome.kind === 'daily_limit' && deps.config.fallbackModel !== model) {
    model = deps.config.fallbackModel;
    outcome = await callProvider(deps, req, model);
  }

  const usageBody = (tokens: number) => ({ usedToday: tokens, dailyBudget: budget });
  switch (outcome.kind) {
    case 'ok': {
      const after = await deps.addUsage(userId, day, outcome.tokens);
      return done(
        respond({
          status: 'ok',
          message: outcome.message,
          model,
          lighter: model !== deps.config.primaryModel,
          usage: usageBody(after.tokens),
        }),
        { tokens: outcome.tokens, model },
      );
    }
    case 'daily_limit':
      return done(
        respond({ status: 'daily_limit', resetAt: nextResetAt(now), usage: usageBody(before.tokens) }),
      );
    case 'busy':
      return done(respond({ status: 'busy', retryAfterSeconds: outcome.retryAfterSeconds }), {
        retryAfter: outcome.retryAfterSeconds,
      });
    case 'down':
      return done(respond({ status: 'provider_down' }), { providerHttp: outcome.httpStatus });
  }
}
