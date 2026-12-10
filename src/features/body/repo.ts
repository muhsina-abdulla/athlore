import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { limitations } from '@/db/schema';
import { newId } from '@/lib/id';
import { enqueue } from '@/sync/enqueue';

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

// Every change is saved and queued for the server in one transaction (sync is synchronous
// inside it), and moves updatedAt, which the sync engine compares.
export async function addLimitation(input: LimitationInput): Promise<void> {
  if (input.area.trim() === '') return;
  const now = new Date();
  const id = newId();
  db.transaction((tx) => {
    tx.insert(limitations).values({ id, ...clean(input), createdAt: now, updatedAt: now }).run();
    enqueue(tx, 'limitation', id);
  });
}

function change(id: string, set: Partial<typeof limitations.$inferInsert>): void {
  db.transaction((tx) => {
    tx.update(limitations)
      .set({ ...set, updatedAt: new Date() })
      .where(eq(limitations.id, id))
      .run();
    enqueue(tx, 'limitation', id);
  });
}

export async function updateLimitation(id: string, input: LimitationInput): Promise<void> {
  if (input.area.trim() === '') return;
  change(id, clean(input));
}

// It no longer applies. Kept, with the day it ended, so the history stays complete.
export async function endLimitation(id: string, endedOn: string): Promise<void> {
  change(id, { endedOn });
}

export async function reopenLimitation(id: string): Promise<void> {
  change(id, { endedOn: null });
}

// Soft delete, for one added by mistake.
export async function deleteLimitation(id: string): Promise<void> {
  change(id, { deletedAt: new Date() });
}
