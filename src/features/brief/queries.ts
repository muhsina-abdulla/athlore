import { and, desc, eq, isNotNull, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';

import { db } from '@/db/client';
import { categories, sessions } from '@/db/schema';

export type BriefCategory = { id: string; name: string };

// Categories you have trained, most recently trained first.
export function useTrainedCategories(): BriefCategory[] {
  const { data } = useLiveQuery(
    db
      .select({ id: categories.id, name: categories.name, trainingDate: sessions.trainingDate })
      .from(sessions)
      .innerJoin(categories, eq(categories.id, sessions.categoryId))
      .where(and(isNull(sessions.deletedAt), isNull(categories.deletedAt), isNotNull(sessions.categoryId)))
      .orderBy(desc(sessions.trainingDate), desc(sessions.createdAt)),
  );
  const seen = new Set<string>();
  const result: BriefCategory[] = [];
  for (const row of data) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    result.push({ id: row.id, name: row.name });
  }
  return result;
}

export type BriefEntry = {
  sessionId: string;
  trainingDate: string;
  text: string;
  // Only for coach feedback.
  coachName: string | null;
};

export type Brief = {
  coachFeedback: BriefEntry[];
  toImprove: BriefEntry[];
  techniques: BriefEntry[];
  lastTrained: string | null;
};

const PER_SECTION = 3;
const LOOK_BACK = 30; // sessions

// What to keep in mind before a class in this category, taken verbatim from the most
// recent sessions in it. Nothing is generated.
export function useBrief(categoryId: string | null): Brief {
  const { data } = useLiveQuery(
    db
      .select({
        id: sessions.id,
        trainingDate: sessions.trainingDate,
        coachFeedback: sessions.coachFeedback,
        coachName: sessions.coachName,
        toImprove: sessions.toImprove,
        techniques: sessions.techniques,
      })
      .from(sessions)
      .where(and(isNull(sessions.deletedAt), eq(sessions.categoryId, categoryId ?? '')))
      .orderBy(desc(sessions.trainingDate), desc(sessions.createdAt))
      .limit(LOOK_BACK),
    [categoryId],
  );

  const pick = (field: 'coachFeedback' | 'toImprove' | 'techniques'): BriefEntry[] =>
    data
      .filter((r) => (r[field] ?? '').trim() !== '')
      .slice(0, PER_SECTION)
      .map((r) => ({
        sessionId: r.id,
        trainingDate: r.trainingDate,
        text: (r[field] ?? '').trim(),
        coachName: field === 'coachFeedback' ? r.coachName : null,
      }));

  return {
    coachFeedback: pick('coachFeedback'),
    toImprove: pick('toImprove'),
    techniques: pick('techniques'),
    lastTrained: data[0]?.trainingDate ?? null,
  };
}
