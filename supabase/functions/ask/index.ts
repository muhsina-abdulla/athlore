// Supabase Edge Function "ask": the only place the Groq key lives. The phone sends the
// chat so far and the tool definitions; the model's reply goes back, and the phone runs any
// tools on its own database. See core.ts for the rules and docs/architecture.md (AI layer).
//
// Deno runtime. Secrets: GROQ_API_KEY (required). SUPABASE_URL, SUPABASE_ANON_KEY and
// SUPABASE_SERVICE_ROLE_KEY are provided by Supabase itself.
import { createClient } from 'npm:@supabase/supabase-js@2';

import {
  DEFAULT_DAILY_BUDGET,
  DEFAULT_FALLBACK_MODEL,
  DEFAULT_PRIMARY_MODEL,
  handleAsk,
  type AskDeps,
} from './core.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

// Only reads the sign-in token's owner; uses the anon key.
const authClient = createClient(url, anonKey, { auth: { persistSession: false } });
// Writes the daily count (the table has no write policy for users).
const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

const budget = Number(Deno.env.get('AI_DAILY_TOKEN_BUDGET'));

const deps: AskDeps = {
  verifyUser: async (jwt) => {
    const { data, error } = await authClient.auth.getUser(jwt);
    return error || !data.user ? null : data.user.id;
  },
  getUsage: async (userId, day) => {
    const { data, error } = await admin
      .from('ai_usage')
      .select('tokens_used, requests')
      .eq('user_id', userId)
      .eq('day', day)
      .maybeSingle();
    // Fail closed: an unreadable count (table missing, database down) must not mean
    // "nothing used today", or the budget would silently stop applying.
    if (error) throw new Error(`ai_usage read failed: ${error.code ?? 'unknown'}`);
    return { tokens: data?.tokens_used ?? 0, requests: data?.requests ?? 0 };
  },
  addUsage: async (userId, day, tokens) => {
    const { data, error } = await admin.rpc('ai_add_usage', {
      p_user: userId,
      p_day: day,
      p_tokens: tokens,
    });
    // The answer is already paid for, so it still goes back; the failure is logged (codes only).
    if (error) console.log('ask_usage_error', JSON.stringify({ code: error.code ?? 'unknown' }));
    const row = Array.isArray(data) ? data[0] : data;
    return { tokens: row?.tokens_used ?? tokens, requests: row?.requests ?? 1 };
  },
  fetch: (input, init) => fetch(input, init),
  now: () => new Date(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  // Statuses and counts only, never the athlete's text.
  log: (event, data) => console.log(event, JSON.stringify(data)),
  config: {
    apiKey: Deno.env.get('GROQ_API_KEY'),
    primaryModel: Deno.env.get('AI_MODEL') ?? DEFAULT_PRIMARY_MODEL,
    fallbackModel: Deno.env.get('AI_FALLBACK_MODEL') ?? DEFAULT_FALLBACK_MODEL,
    dailyBudget: Number.isFinite(budget) && budget > 0 ? budget : DEFAULT_DAILY_BUDGET,
  },
};

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    // handleAsk answers bad_request.
  }
  let result: Awaited<ReturnType<typeof handleAsk>>;
  try {
    result = await handleAsk({ authorization: req.headers.get('authorization'), body }, deps);
  } catch (e) {
    // Status only, never the athlete's text.
    console.log('ask', JSON.stringify({ status: 'provider_down', error: e instanceof Error ? e.message : 'unknown' }));
    result = { httpStatus: 500, body: { status: 'provider_down' } };
  }
  return new Response(JSON.stringify(result.body), {
    status: result.httpStatus,
    headers: { ...cors, 'content-type': 'application/json' },
  });
});
