import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

import { isSyncConfigured, supabase } from '@/lib/supabase';

import type { AskRequest, AskResponse, AskStatus } from '../../../supabase/functions/ask/core';
import type { CallResult } from './loop';

const KNOWN: readonly AskStatus[] = [
  'ok',
  'not_signed_in',
  'daily_limit',
  'busy',
  'provider_down',
  'blocked_off_topic',
  'bad_request',
  'not_configured',
];

function asResponse(value: unknown): Partial<AskResponse> | null {
  if (typeof value !== 'object' || value === null) return null;
  const status = (value as { status?: unknown }).status;
  return typeof status === 'string' && (KNOWN as readonly string[]).includes(status)
    ? (value as AskResponse)
    : null;
}

// One call to the Edge Function, mapped to a status the screen can show. It never throws.
export async function callAsk(req: AskRequest): Promise<CallResult> {
  // No Supabase set up on this build: there is no function to call.
  if (!supabase || !isSyncConfigured) return { status: 'not_configured', response: {} };

  const { data, error } = await supabase.functions.invoke('ask', { body: req });

  if (error) {
    // No connection to reach the server at all.
    if (error instanceof FunctionsFetchError) return { status: 'offline', response: {} };
    if (error instanceof FunctionsHttpError) {
      const res = error.context as Response;
      if (res.status === 404) return { status: 'not_configured', response: {} };
      if (res.status === 401) return { status: 'not_signed_in', response: {} };
      // The function's own typed answers on other HTTP codes (400, 503).
      const body = asResponse(await res.json().catch(() => null));
      if (body) return { status: body.status as Exclude<AskStatus, 'ok'>, response: body };
    }
    return { status: 'provider_down', response: {} };
  }

  const body = asResponse(data);
  if (!body) return { status: 'provider_down', response: {} };
  if (body.status === 'ok') return { status: 'ok', response: body as AskResponse };
  return { status: body.status as Exclude<AskStatus, 'ok'>, response: body };
}
