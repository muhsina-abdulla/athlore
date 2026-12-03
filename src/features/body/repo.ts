import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { limitations } from '@/db/schema';
import { newId } from '@/lib/id';

export type LimitationInput = {
  area: string;
  muscleGroups: string[];
  avoid: string;
  note: string;
  since: string;
};

function clean(input: LimitationInput) {
  const blank = (s: string) => (s.trim() === '' ? null : s.trim());
  return {
    area: input.area.trim(),
    muscleGroups: input.muscleGroups.length > 0 ? JSON.stringify(input.muscleGroups) : null,
    avoid: blank(input.avoid),
    note: blank(input.note),
    since: input.since,
  };
}

export async function addLimitation(input: LimitationInput): Promise<void> {
  if (input.area.trim() === '') return;
  const now = new Date();
  await db.insert(limitations).values({ id: newId(), ...clean(input), createdAt: now, updatedAt: now });
}

export async function updateLimitation(id: string, input: LimitationInput): Promise<void> {
  if (input.area.trim() === '') return;
  await db
    .update(limitations)
    .set({ ...clean(input), updatedAt: new Date() })
    .where(eq(limitations.id, id));
}

// It no longer applies. Kept, with the day it ended, so the history stays complete.
export async function endLimitation(id: string, endedOn: string): Promise<void> {
  await db.update(limitations).set({ endedOn, updatedAt: new Date() }).where(eq(limitations.id, id));
}

export async function reopenLimitation(id: string): Promise<void> {
  await db.update(limitations).set({ endedOn: null, updatedAt: new Date() }).where(eq(limitations.id, id));
}

// Soft delete, for one added by mistake.
export async function deleteLimitation(id: string): Promise<void> {
  const now = new Date();
  await db.update(limitations).set({ deletedAt: now, updatedAt: now }).where(eq(limitations.id, id));
}
