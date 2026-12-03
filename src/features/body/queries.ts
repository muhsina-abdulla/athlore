import { desc, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';

import { db } from '@/db/client';
import { limitations } from '@/db/schema';

export type Limitation = {
  id: string;
  area: string;
  muscleGroups: string[];
  avoid: string | null;
  note: string | null;
  since: string;
  endedOn: string | null;
};

function parseGroups(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

// Every limitation that isn't deleted, current ones first, newest first.
export function useLimitations(): Limitation[] {
  const { data } = useLiveQuery(
    db
      .select()
      .from(limitations)
      .where(isNull(limitations.deletedAt))
      .orderBy(desc(limitations.since), desc(limitations.createdAt)),
  );
  const rows = data.map((r) => ({
    id: r.id,
    area: r.area,
    muscleGroups: parseGroups(r.muscleGroups),
    avoid: r.avoid,
    note: r.note,
    since: r.since,
    endedOn: r.endedOn,
  }));
  return [...rows.filter((r) => !r.endedOn), ...rows.filter((r) => r.endedOn)];
}
