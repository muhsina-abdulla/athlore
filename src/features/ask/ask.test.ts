import { describe, expect, it } from 'vitest';

import { blocksToText, fallbackAnswer, parseAnswer, parseStoredBlocks } from '@/features/ask/answer';
import { runAsk, type CallResult } from '@/features/ask/loop';
import type { AskDb } from '@/features/ask/tools';
import type { AskRequest, AskResponse, ToolCall } from '../../../supabase/functions/ask/core';

const known = (id: string) => (id === 's1' ? 'uuid-1' : null);

describe('parseAnswer', () => {
  it('parses blocks and resolves citations', () => {
    const raw = JSON.stringify({
      blocks: [
        { label: 'recorded', text: ' You trained. ', sessionIds: ['s1', 's1', 'bogus', 5] },
        { label: 'suggestion', text: 'Rest.' },
      ],
    });
    const out = parseAnswer(raw, known)!;
    expect(out[0]).toEqual({ label: 'recorded', text: 'You trained.', sessionIds: ['uuid-1'] });
    expect(out[1].sessionIds).toEqual([]);
  });
  it('marks a recorded block without a real citation as uncited', () => {
    const out = parseAnswer('{"blocks":[{"label":"recorded","text":"x","sessionIds":["nope"]}]}', known)!;
    expect(out[0].uncited).toBe(true);
  });
  it('accepts fenced or wrapped JSON, arrays and single blocks', () => {
    expect(parseAnswer('Here: {"label":"note","text":"hi"} done', known)).toHaveLength(1);
    expect(parseAnswer('[{"label":"note","text":"a"},{"label":"analysis","text":"b"}]', known)).toHaveLength(2);
  });
  it('rejects a reply with one bad block, unknown labels, or nothing', () => {
    expect(parseAnswer('{"blocks":[{"label":"note","text":"a"},{"label":"fact","text":"b"}]}', known)).toBeNull();
    expect(parseAnswer('{"blocks":[]}', known)).toBeNull();
    expect(parseAnswer('{"label":"note","text":"  "}', known)).toBeNull();
    expect(parseAnswer(null, known)).toBeNull();
    expect(parseAnswer('plain words', known)).toBeNull();
  });
  it('caps blocks and text length', () => {
    const blocks = Array.from({ length: 9 }, () => ({ label: 'note', text: 'x'.repeat(2000) }));
    const out = parseAnswer(JSON.stringify(blocks), known)!;
    expect(out).toHaveLength(6);
    expect(out[0].text).toHaveLength(1200);
  });
});

describe('fallback and stored blocks', () => {
  it('labels unchecked plain text as a suggestion', () => {
    expect(fallbackAnswer('Some advice')).toEqual([{ label: 'suggestion', text: 'Some advice', sessionIds: [] }]);
    expect(fallbackAnswer('{"broken')).toBeNull();
    expect(fallbackAnswer('  ')).toBeNull();
    expect(fallbackAnswer(null)).toBeNull();
  });
  it('reads stored blocks back keeping ids and drops garbage', () => {
    const json = JSON.stringify([
      { label: 'recorded', text: 'a', sessionIds: ['real-id'] },
      { label: 'x', text: 'bad' },
    ]);
    const out = parseStoredBlocks(json);
    expect(out).toHaveLength(1);
    expect(out[0].sessionIds).toEqual(['real-id']);
    expect(parseStoredBlocks('nope')).toEqual([]);
    expect(parseStoredBlocks(null)).toEqual([]);
    expect(blocksToText(out)).toBe('a');
  });
});

describe('runAsk loop', () => {
  const db = {} as unknown as AskDb;
  const ok = (message: AskResponse['message']): CallResult => ({
    status: 'ok',
    response: { status: 'ok', message },
  });
  const toolCall = (id: string, name: string): ToolCall => ({
    id,
    type: 'function',
    function: { name, arguments: '{}' },
  });
  const answer = JSON.stringify({ blocks: [{ label: 'note', text: 'done' }] });

  it('returns a direct valid answer in one call', async () => {
    const calls: AskRequest[] = [];
    const out = await runAsk({
      question: 'hi',
      history: [],
      db,
      today: '2026-12-10',
      call: async (r) => (calls.push(r), ok({ content: answer })),
    });
    expect(calls).toHaveLength(1);
    expect(out.kind).toBe('answer');
  });

  it('runs tools, then asks for the final JSON answer', async () => {
    const calls: AskRequest[] = [];
    const out = await runAsk({
      question: 'hi',
      history: [],
      db,
      today: '2026-12-10',
      call: async (r) => {
        calls.push(r);
        if (r.json) return ok({ content: answer });
        return ok({ content: null, tool_calls: [toolCall('a', 'nope')] });
      },
    });
    // 3 tool rounds, then the final call
    expect(calls).toHaveLength(4);
    expect(calls[3].json).toBe(true);
    expect(calls[3].tools).toBeUndefined();
    expect(out.kind).toBe('answer');
  });

  it('answers every tool call, including ones over the per-round cap', async () => {
    const calls: AskRequest[] = [];
    await runAsk({
      question: 'hi',
      history: [],
      db,
      today: '2026-12-10',
      call: async (r) => {
        calls.push(r);
        if (calls.length === 1) {
          return ok({ content: null, tool_calls: ['a', 'b', 'c', 'd', 'e'].map((i) => toolCall(i, 'nope')) });
        }
        return ok({ content: answer });
      },
    });
    const tools = calls[1].messages.filter((m) => m.role === 'tool');
    expect(tools).toHaveLength(5);
    expect(tools[4]).toMatchObject({ content: expect.stringContaining('Too many calls') });
  });

  it('passes a non-ok status through and trims the history', async () => {
    const out = await runAsk({
      question: 'hi',
      history: Array.from({ length: 10 }, (_, i) => ({ role: 'user' as const, text: `t${i}` })),
      db,
      today: '2026-12-10',
      call: async (r) => {
        expect(r.messages).toHaveLength(1 + 4 + 1);
        return { status: 'daily_limit', response: { status: 'daily_limit' } };
      },
    });
    expect(out).toMatchObject({ kind: 'status', status: 'daily_limit' });
  });

  it('falls back to a note when nothing usable comes back', async () => {
    const out = await runAsk({
      question: 'hi',
      history: [],
      db,
      today: '2026-12-10',
      call: async () => ok({ content: '{"broken' }),
    });
    expect(out.kind === 'answer' && out.blocks[0].label).toBe('note');
  });
});
