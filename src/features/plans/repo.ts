import { asc, eq, max } from 'drizzle-orm';

import { db } from '@/db/client';
import { planBlocks, planItems, plans, type PlanBlockType, type PlanItemType } from '@/db/schema';
import { BLOCK_LABELS, type PlanTarget } from '@/features/plans/types';
import { newId } from '@/lib/id';

// The Expo SQLite driver runs transactions synchronously: every callback is sync and
// every statement ends in .run().

type PlanInput = {
  title: string;
  plannedDate: string;
  categoryId: string | null;
  durationMinutes: number | null;
};

export async function createPlan(input: PlanInput): Promise<string | null> {
  const title = input.title.trim();
  if (title === '') return null;
  const id = newId();
  const now = new Date();
  await db.insert(plans).values({ id, ...input, title, createdAt: now, updatedAt: now });
  return id;
}

export async function updatePlan(id: string, input: PlanInput): Promise<void> {
  const title = input.title.trim();
  if (title === '') return;
  await db
    .update(plans)
    .set({ ...input, title, updatedAt: new Date() })
    .where(eq(plans.id, id));
}

// Soft delete. The logged session, if any, is not touched.
export async function deletePlan(id: string): Promise<void> {
  const now = new Date();
  await db.update(plans).set({ deletedAt: now, updatedAt: now }).where(eq(plans.id, id));
}

export async function setLoggedSession(planId: string, sessionId: string): Promise<void> {
  await db
    .update(plans)
    .set({ loggedSessionId: sessionId, updatedAt: new Date() })
    .where(eq(plans.id, planId));
}

// ---------- Blocks ----------

export async function addBlock(planId: string, type: PlanBlockType): Promise<string> {
  const [{ top }] = await db
    .select({ top: max(planBlocks.position) })
    .from(planBlocks)
    .where(eq(planBlocks.planId, planId));
  const id = newId();
  const now = new Date();
  await db.insert(planBlocks).values({
    id,
    planId,
    position: (top ?? -1) + 1,
    type,
    title: BLOCK_LABELS[type],
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

export async function renameBlock(id: string, title: string): Promise<void> {
  await db.update(planBlocks).set({ title, updatedAt: new Date() }).where(eq(planBlocks.id, id));
}

export async function deleteBlock(id: string): Promise<void> {
  db.transaction((tx) => {
    tx.delete(planItems).where(eq(planItems.blockId, id)).run();
    tx.delete(planBlocks).where(eq(planBlocks.id, id)).run();
  });
}

// Swaps a block with its neighbour above (-1) or below (1).
export async function moveBlock(planId: string, id: string, direction: -1 | 1): Promise<void> {
  const rows = await db
    .select({ id: planBlocks.id, position: planBlocks.position })
    .from(planBlocks)
    .where(eq(planBlocks.planId, planId))
    .orderBy(asc(planBlocks.position));
  const from = rows.findIndex((r) => r.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= rows.length) return;
  const order = rows.map((r) => r.id);
  [order[from], order[to]] = [order[to], order[from]];
  db.transaction((tx) => {
    order.forEach((blockId, position) => {
      tx.update(planBlocks).set({ position }).where(eq(planBlocks.id, blockId)).run();
    });
  });
}

// ---------- Items ----------

type ItemInput = {
  itemType: PlanItemType;
  text: string;
  exerciseId?: string | null;
  target?: PlanTarget | null;
};

export async function addItem(blockId: string, input: ItemInput): Promise<string | null> {
  const text = input.text.trim();
  if (text === '') return null;
  const [{ top }] = await db
    .select({ top: max(planItems.position) })
    .from(planItems)
    .where(eq(planItems.blockId, blockId));
  const id = newId();
  const now = new Date();
  await db.insert(planItems).values({
    id,
    blockId,
    position: (top ?? -1) + 1,
    itemType: input.itemType,
    text,
    exerciseId: input.exerciseId ?? null,
    target: input.target ? JSON.stringify(input.target) : null,
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

export async function updateItem(
  id: string,
  patch: { text?: string; target?: PlanTarget | null },
): Promise<void> {
  const set: Partial<typeof planItems.$inferInsert> = { updatedAt: new Date() };
  if (patch.text !== undefined) set.text = patch.text;
  if (patch.target !== undefined) set.target = patch.target ? JSON.stringify(patch.target) : null;
  await db.update(planItems).set(set).where(eq(planItems.id, id));
}

export async function deleteItem(id: string): Promise<void> {
  await db.delete(planItems).where(eq(planItems.id, id));
}

export async function moveItem(blockId: string, id: string, direction: -1 | 1): Promise<void> {
  const rows = await db
    .select({ id: planItems.id })
    .from(planItems)
    .where(eq(planItems.blockId, blockId))
    .orderBy(asc(planItems.position));
  const from = rows.findIndex((r) => r.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= rows.length) return;
  const order = rows.map((r) => r.id);
  [order[from], order[to]] = [order[to], order[from]];
  db.transaction((tx) => {
    order.forEach((itemId, position) => {
      tx.update(planItems).set({ position }).where(eq(planItems.id, itemId)).run();
    });
  });
}

// Ticking saves at once, so it survives an app restart.
export async function setItemChecked(id: string, checked: boolean): Promise<void> {
  const now = new Date();
  await db
    .update(planItems)
    .set({ checkedAt: checked ? now : null, updatedAt: now })
    .where(eq(planItems.id, id));
}
