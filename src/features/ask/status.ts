import { create } from 'zustand';

import type { AskStatus } from '../../../supabase/functions/ask/core';
import type { AskOutcome } from './loop';

// What the screen last learned about the AI. Starts as "unknown" (no line shown) until the
// first answer, so it never claims the AI is available before anything is known.
export type AiState = {
  status: AskStatus | 'offline' | 'unknown';
  resetAt: string | null;
  // Epoch ms when a busy status clears.
  retryAt: number | null;
  usedToday: number | null;
  dailyBudget: number | null;
  lighter: boolean;
};

type Store = AiState & { apply: (outcome: AskOutcome) => void };

export const useAiStatus = create<Store>((set) => ({
  status: 'unknown',
  resetAt: null,
  retryAt: null,
  usedToday: null,
  dailyBudget: null,
  lighter: false,
  apply: (outcome) => {
    const r = outcome.response;
    set((prev) => ({
      status: outcome.kind === 'answer' ? 'ok' : outcome.status,
      resetAt: r.resetAt ?? null,
      retryAt: r.retryAfterSeconds ? Date.now() + r.retryAfterSeconds * 1000 : null,
      usedToday: r.usage?.usedToday ?? prev.usedToday,
      dailyBudget: r.usage?.dailyBudget ?? prev.dailyBudget,
      lighter: outcome.kind === 'answer' ? Boolean(r.lighter) : prev.lighter,
    }));
  },
}));

const k = (n: number) => `${Math.round(n / 1000)}k`;

// The quiet line under the chat: what the AI can do right now.
export function statusLine(s: AiState, now: number = Date.now()): string {
  switch (s.status) {
    case 'daily_limit': {
      const at = s.resetAt
        ? new Date(s.resetAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
        : null;
      return at ? `Daily limit reached, resets at ${at}` : 'Daily limit reached';
    }
    case 'busy': {
      if (s.retryAt === null) return 'AI busy, try again shortly';
      const secs = Math.ceil((s.retryAt - now) / 1000);
      return secs > 0 ? `AI busy, try again in ${secs} s` : 'You can ask again now';
    }
    case 'unknown':
      return '';
    case 'offline':
      return 'Offline';
    case 'not_signed_in':
      return 'Sign in to use AI';
    case 'not_configured':
      return 'Not set up yet';
    case 'provider_down':
      return 'AI is unavailable right now';
    case 'bad_request':
      return 'AI available';
    case 'blocked_off_topic':
    case 'ok': {
      const base = s.lighter ? 'AI available, lighter model' : 'AI available';
      return s.usedToday !== null && s.dailyBudget !== null
        ? `${base} · ${k(s.usedToday)} of ${k(s.dailyBudget)} used today`
        : base;
    }
  }
}
