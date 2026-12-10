import { addDays, fromDateKey, toDateKey } from '@/lib/dates';
import { progressOf, type Criteria, type SessionFact } from '@/features/goals/criteria';

// Small analysis for a measurable milestone: how long it took, and (only when there is
// enough recent training to go on) roughly how long is left. Pure, no React Native.

const DAY_MS = 86_400_000;
export const PACE_WINDOW_DAYS = 28;
const MIN_RECENT_SESSIONS = 3;
const MAX_WEEKS_AWAY = 104;

// Whole calendar days from `from` to `to`, in the athlete's local calendar.
export function daysBetween(from: Date, to: Date): number {
  const a = fromDateKey(toDateKey(from)).getTime();
  const b = fromDateKey(toDateKey(to)).getTime();
  return Math.max(0, Math.round((b - a) / DAY_MS));
}

export function describeDuration(days: number): string {
  if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'}`;
  if (days < 70) return `${Math.round(days / 7)} weeks`;
  return `${Math.round(days / 30)} months`;
}

// "Took 12 days from when you set it.", or null if it isn't completed.
export function completionNote(createdAt: Date, completedAt: Date | null): string | null {
  if (!completedAt) return null;
  const days = daysBetween(createdAt, completedAt);
  return days === 0
    ? 'Completed the same day it was set.'
    : `Took ${describeDuration(days)} from when you set it.`;
}

// Weeks left at the pace of the last four weeks, or null when the data is too thin
// (fewer than three counted sessions in that window, nothing added, or already met).
export function weeksAtCurrentPace(
  criteria: Criteria,
  facts: SessionFact[],
  today: string,
): number | null {
  const now = progressOf(criteria, facts);
  if (now.met) return null;

  const windowStart = addDays(today, -(PACE_WINDOW_DAYS - 1));
  const since = criteria.since && criteria.since > windowStart ? criteria.since : windowStart;
  const recentFacts = facts.filter((f) => f.trainingDate <= today);
  const recentCriteria = { ...criteria, since };
  const recentSessions = progressOf({ ...recentCriteria, metric: 'sessions' }, recentFacts).current;
  if (recentSessions < MIN_RECENT_SESSIONS) return null;

  const added = progressOf(recentCriteria, recentFacts).current;
  if (!(added > 0)) return null;
  const perWeek = added / (PACE_WINDOW_DAYS / 7);
  const weeks = Math.ceil((now.target - now.current) / perWeek);
  return weeks > MAX_WEEKS_AWAY ? null : Math.max(weeks, 1);
}

export function paceNote(weeks: number | null): string | null {
  if (weeks === null) return null;
  return weeks === 1
    ? 'At your pace of the last 4 weeks, about 1 week to go.'
    : `At your pace of the last 4 weeks, about ${weeks} weeks to go.`;
}
