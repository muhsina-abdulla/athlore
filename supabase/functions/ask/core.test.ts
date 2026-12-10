import { describe, expect, it } from 'vitest';

import {
  handleAsk,
  LIMITS,
  nextResetAt,
  parseRequest,
  precheck,
  utcDay,
  type AskDeps,
  type ChatMessage,
} from './core';

const user = (content: string): ChatMessage => ({ role: 'user', content });

describe('precheck', () => {
  it('only checks a fresh user question', () => {
    expect(precheck([{ role: 'tool', tool_call_id: 'x', content: 'write a poem' }])).toBeNull();
    expect(precheck([])).toBeNull();
  });
  it('blocks obviously unrelated and long questions', () => {
    expect(precheck([user('write me a poem')])).toBe('off_topic');
    expect(precheck([user('x'.repeat(LIMITS.maxUserChars + 1))])).toBe('too_long');
  });
  it('lets training-related questions through even with off-topic words', () => {
    expect(precheck([user('protein pancake recipe for pasta after training')])).toBeNull();
    expect(precheck([user('How was my sparring this month?')])).toBeNull();
  });
});

describe('parseRequest', () => {
  it('accepts a valid request', () => {
    expect(parseRequest({ messages: [user('hi')], json: true })?.json).toBe(true);
  });
  it('rejects malformed input', () => {
    expect(parseRequest(null)).toBeNull();
    expect(parseRequest({ messages: [] })).toBeNull();
    expect(parseRequest({ messages: [{ role: 'bot', content: 'x' }] })).toBeNull();
    expect(parseRequest({ messages: [{ role: 'user', content: null }] })).toBeNull();
    expect(parseRequest({ messages: [{ role: 'user', content: 'x', tool_calls: [] }] })).toBeNull();
    expect(parseRequest({ messages: [user('x')], json: 'yes' })).toBeNull();
    expect(parseRequest({ messages: [user('x')], tools: [{}] })).toBeNull();
    expect(parseRequest({ messages: Array.from({ length: 41 }, () => user('x')) })).toBeNull();
    expect(parseRequest({ messages: [user('x'.repeat(LIMITS.maxMessageChars + 1))] })).toBeNull();
  });
  it('allows an assistant message with tool calls and no content', () => {
    expect(parseRequest({ messages: [{ role: 'assistant', content: null, tool_calls: [] }] })).not.toBeNull();
  });
});

describe('time helpers', () => {
  it('uses UTC days and the next UTC midnight', () => {
    const d = new Date('2026-12-10T23:59:00Z');
    expect(utcDay(d)).toBe('2026-12-10');
    expect(nextResetAt(d)).toBe('2026-12-11T00:00:00.000Z');
    expect(nextResetAt(new Date('2026-12-31T10:00:00Z'))).toBe('2027-01-01T00:00:00.000Z');
  });
});

describe('handleAsk', () => {
  const groq = (status: number, body: unknown, headers: Record<string, string> = {}) =>
    (async () =>
      new Response(JSON.stringify(body), { status, headers })) as unknown as typeof fetch;
  const okBody = { choices: [{ message: { content: 'hello' } }], usage: { total_tokens: 50 } };

  function deps(over: Partial<AskDeps> = {}, used = 0): AskDeps & { added: number[]; sleeps: number[] } {
    const added: number[] = [];
    const sleeps: number[] = [];
    return {
      added,
      sleeps,
      verifyUser: async (jwt) => (jwt === 'good' ? 'u1' : null),
      getUsage: async () => ({ tokens: used, requests: 0 }),
      addUsage: async (_u, _d, t) => (added.push(t), { tokens: used + t, requests: 1 }),
      fetch: groq(200, okBody),
      now: () => new Date('2026-12-10T12:00:00Z'),
      sleep: async (ms) => void sleeps.push(ms),
      log: () => {},
      config: { apiKey: 'k', primaryModel: 'big', fallbackModel: 'small', dailyBudget: 1000 },
      ...over,
    };
  }
  const input = (auth: string | null = 'Bearer good', body: unknown = { messages: [user('my training')] }) => ({
    authorization: auth,
    body,
  });

  it('rejects missing or bad sign-in without a model call', async () => {
    expect((await handleAsk(input(null), deps())).httpStatus).toBe(401);
    expect((await handleAsk(input('Bearer bad'), deps())).body.status).toBe('not_signed_in');
  });
  it('rejects bad requests and off-topic ones', async () => {
    expect((await handleAsk(input('Bearer good', {}), deps())).body.status).toBe('bad_request');
    const r = await handleAsk(input('Bearer good', { messages: [user('tell me a joke')] }), deps());
    expect(r.body).toMatchObject({ status: 'blocked_off_topic', reason: 'off_topic' });
  });
  it('reports not configured without a key', async () => {
    const d = deps();
    d.config.apiKey = undefined;
    expect((await handleAsk(input(), d)).httpStatus).toBe(503);
  });
  it('stops at the daily budget', async () => {
    const r = await handleAsk(input(), deps({}, 1000));
    expect(r.body).toMatchObject({ status: 'daily_limit', resetAt: '2026-12-11T00:00:00.000Z' });
  });
  it('answers and records usage', async () => {
    const d = deps();
    const r = await handleAsk(input(), d);
    expect(r.body).toMatchObject({ status: 'ok', model: 'big', lighter: false, message: { content: 'hello' } });
    expect(d.added).toEqual([50]);
  });
  it('falls back to the small model on a daily provider limit', async () => {
    let calls = 0;
    const d = deps({
      fetch: (async () => {
        calls += 1;
        return calls === 1
          ? new Response(JSON.stringify({ error: { message: 'tokens per day (TPD) reached' } }), { status: 429 })
          : new Response(JSON.stringify(okBody), { status: 200 });
      }) as unknown as typeof fetch,
    });
    const r = await handleAsk(input(), d);
    expect(r.body).toMatchObject({ status: 'ok', model: 'small', lighter: true });
  });
  it('waits out a short per-minute limit once, reports a long one as busy', async () => {
    let calls = 0;
    const d = deps({
      fetch: (async () => {
        calls += 1;
        return calls === 1
          ? new Response('{}', { status: 429, headers: { 'retry-after': '3' } })
          : new Response(JSON.stringify(okBody), { status: 200 });
      }) as unknown as typeof fetch,
    });
    expect((await handleAsk(input(), d)).body.status).toBe('ok');
    expect(d.sleeps).toEqual([3000]);
    const busy = await handleAsk(input(), deps({ fetch: groq(429, {}, { 'retry-after': '60' }) }));
    expect(busy.body).toMatchObject({ status: 'busy', retryAfterSeconds: 60 });
  });
  it('maps provider failures to provider_down', async () => {
    expect((await handleAsk(input(), deps({ fetch: groq(500, {}) }))).body.status).toBe('provider_down');
    const boom = (async () => {
      throw new Error('net');
    }) as unknown as typeof fetch;
    expect((await handleAsk(input(), deps({ fetch: boom }))).body.status).toBe('provider_down');
    expect((await handleAsk(input(), deps({ fetch: groq(200, { choices: [] }) }))).body.status).toBe('provider_down');
  });
  it('never logs the question text', async () => {
    const logs: string[] = [];
    await handleAsk(input(), deps({ log: (e, d) => void logs.push(e + JSON.stringify(d)) }));
    expect(logs.join('')).not.toContain('my training');
  });
});
