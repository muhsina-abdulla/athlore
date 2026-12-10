import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { db } from '@/db/client';
import { coaches, sessions } from '@/db/schema';
import { cleanCoachName, splitCoachNames } from '@/features/coaches/names';
import { newId } from '@/lib/id';
import { enqueue } from '@/sync/enqueue';

export type CoachOption = { name: string; sessions: number };

// Coaches to offer: the saved ones, plus any named in a session (so they are still
// there after a reinstall). Most used first, then alphabetical. A removed coach stays
// hidden. The count is how many sessions name them.
export function useCoaches(): CoachOption[] {
  const { data: saved } = useLiveQuery(db.select().from(coaches));
  const { data: used } = useLiveQuery(
    db
      .select({ coachName: sessions.coachName })
      .from(sessions)
      .where(and(isNull(sessions.deletedAt), isNotNull(sessions.coachName))),
  );

  return useMemo(() => {
    const found = new Map<string, CoachOption>();
    for (const row of used) {
      for (const name of splitCoachNames(row.coachName ?? '')) {
        const key = name.toLowerCase();
        const entry = found.get(key);
        if (entry) entry.sessions += 1;
        else found.set(key, { name, sessions: 1 });
      }
    }
    for (const row of saved) {
      const key = row.name.toLowerCase();
      if (row.deletedAt) found.delete(key);
      else if (!found.has(key)) found.set(key, { name: row.name, sessions: 0 });
    }
    return [...found.values()].sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name));
  }, [saved, used]);
}

async function findCoach(name: string) {
  const [row] = await db
    .select()
    .from(coaches)
    .where(eq(sql`lower(${coaches.name})`, name.toLowerCase()))
    .limit(1);
  return row;
}

// Returns the name to select: the existing spelling when the coach is already known.
// Each change is saved and queued for the server in one transaction.
export async function addCoach(raw: string): Promise<string | null> {
  const name = cleanCoachName(raw);
  if (name === '') return null;
  const now = new Date();
  const existing = await findCoach(name);
  if (!existing) {
    const id = newId();
    db.transaction((tx) => {
      tx.insert(coaches).values({ id, name, createdAt: now, updatedAt: now }).run();
      enqueue(tx, 'coach', id);
    });
    return name;
  }
  if (existing.deletedAt) {
    db.transaction((tx) => {
      tx.update(coaches).set({ deletedAt: null, updatedAt: now }).where(eq(coaches.id, existing.id)).run();
      enqueue(tx, 'coach', existing.id);
    });
  }
  return existing.name;
}

// Stops offering the coach. Sessions that name them keep the name.
export async function removeCoach(name: string): Promise<void> {
  const now = new Date();
  const existing = await findCoach(name);
  db.transaction((tx) => {
    if (existing) {
      tx.update(coaches).set({ deletedAt: now, updatedAt: now }).where(eq(coaches.id, existing.id)).run();
      enqueue(tx, 'coach', existing.id);
    } else {
      const id = newId();
      tx.insert(coaches).values({ id, name, createdAt: now, updatedAt: now, deletedAt: now }).run();
      enqueue(tx, 'coach', id);
    }
  });
}
