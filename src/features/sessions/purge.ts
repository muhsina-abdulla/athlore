import { and, inArray, isNotNull, lt } from 'drizzle-orm';
import { useEffect } from 'react';

import { useAuth } from '@/auth/store';
import { db } from '@/db/client';
import {
  drafts,
  exerciseSets,
  milestoneSessions,
  outbox,
  sessionExercises,
  sessions,
  sessionTypeAssignments,
} from '@/db/schema';
import { supabase } from '@/lib/supabase';

// Recently deleted works like a recycle bin: a deleted session is kept this long, then
// removed for good.
export const DELETED_RETENTION_DAYS = 90;

const DAY_MS = 24 * 60 * 60 * 1000;

// Whole days left before a session deleted at `deletedAt` is removed for good.
export function daysUntilPurge(deletedAt: Date, now: Date = new Date()): number {
  const left = deletedAt.getTime() + DELETED_RETENTION_DAYS * DAY_MS - now.getTime();
  return Math.max(0, Math.ceil(left / DAY_MS));
}

let purging = false;

export type PurgeResult = { ok: true; removed: number } | { ok: false; reason: 'signed_out' | 'server' };

// Removes sessions for good, with their exercises and sets, from this phone and from the
// server. When signed in, the server copy goes first: if that fails nothing is removed
// here, so the two never disagree.
async function removeForGood(ids: string[]): Promise<PurgeResult> {
  if (ids.length === 0) return { ok: true, removed: 0 };

  if (supabase) {
    // Signed out with a server configured: wait, so the server copy isn't left behind.
    if (useAuth.getState().status !== 'signedIn') return { ok: false, reason: 'signed_out' };
    const { error } = await supabase.from('sessions').delete().in('id', ids);
    if (error) return { ok: false, reason: 'server' };
  }

  db.transaction((tx) => {
    const exerciseRows = tx
      .select({ id: sessionExercises.id })
      .from(sessionExercises)
      .where(inArray(sessionExercises.sessionId, ids))
      .all();
    const exerciseIds = exerciseRows.map((r) => r.id);
    if (exerciseIds.length > 0) {
      tx.delete(exerciseSets).where(inArray(exerciseSets.sessionExerciseId, exerciseIds)).run();
    }
    tx.delete(sessionExercises).where(inArray(sessionExercises.sessionId, ids)).run();
    tx.delete(sessionTypeAssignments).where(inArray(sessionTypeAssignments.sessionId, ids)).run();
    tx.delete(milestoneSessions).where(inArray(milestoneSessions.sessionId, ids)).run();
    tx.delete(drafts).where(inArray(drafts.sessionId, ids)).run();
    tx.delete(outbox).where(inArray(outbox.entityId, ids)).run();
    tx.delete(sessions).where(inArray(sessions.id, ids)).run();
  });
  return { ok: true, removed: ids.length };
}

// Removes sessions that have been in Recently deleted longer than the retention period.
// Returns how many were removed.
export async function purgeExpiredSessions(now: Date = new Date()): Promise<number> {
  if (purging) return 0;
  purging = true;
  try {
    const cutoff = new Date(now.getTime() - DELETED_RETENTION_DAYS * DAY_MS);
    const expired = await db
      .select({ id: sessions.id })
      .from(sessions)
      .where(and(isNotNull(sessions.deletedAt), lt(sessions.deletedAt, cutoff)));
    const result = await removeForGood(expired.map((r) => r.id));
    return result.ok ? result.removed : 0;
  } finally {
    purging = false;
  }
}

// Empties Recently deleted: every deleted session is removed for good, now.
export async function emptyDeletedSessions(): Promise<PurgeResult> {
  const deleted = await db.select({ id: sessions.id }).from(sessions).where(isNotNull(sessions.deletedAt));
  return removeForGood(deleted.map((r) => r.id));
}

// Runs the clean-up when the app starts and after signing in.
export function usePurgeExpiredSessions() {
  const status = useAuth((s) => s.status);
  useEffect(() => {
    if (status === 'signedIn' || status === 'localOnly') void purgeExpiredSessions();
  }, [status]);
}
