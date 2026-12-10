import { asc, eq, isNull } from 'drizzle-orm';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

import * as schema from '@/db/schema';
import { categories, sessionTypeAssignments, sessions, sessionTypes } from '@/db/schema';
import type { StatFact } from '@/features/analytics/stats';

// The two queries behind StatFact, shared by the live hook (useStatFacts) and the Ask
// tools, so the rules (deleted sessions never count) live in one place. They import no
// React Native, so they run in node too.

// Any Drizzle SQLite database with this schema: the phone's (expo-sqlite) or a test one.
export type SchemaDb = BaseSQLiteDatabase<'sync', any, typeof schema>;

export function statSessionsQuery(db: SchemaDb) {
  return db
    .select({
      id: sessions.id,
      trainingDate: sessions.trainingDate,
      categoryName: categories.name,
      durationMinutes: sessions.durationMinutes,
      rating: sessions.rating,
    })
    .from(sessions)
    .leftJoin(categories, eq(categories.id, sessions.categoryId))
    .where(isNull(sessions.deletedAt))
    .orderBy(asc(sessions.trainingDate));
}

export function statTypesQuery(db: SchemaDb) {
  return db
    .select({ sessionId: sessionTypeAssignments.sessionId, name: sessionTypes.name })
    .from(sessionTypeAssignments)
    .innerJoin(sessionTypes, eq(sessionTypes.id, sessionTypeAssignments.sessionTypeId));
}

export function joinStatFacts(
  rows: Omit<StatFact, 'typeNames'>[],
  assigned: { sessionId: string; name: string }[],
): StatFact[] {
  const byId = new Map<string, string[]>();
  for (const a of assigned) {
    const names = byId.get(a.sessionId);
    if (names) names.push(a.name);
    else byId.set(a.sessionId, [a.name]);
  }
  return rows.map((r) => ({ ...r, typeNames: byId.get(r.id) ?? [] }));
}
