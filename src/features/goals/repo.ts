import { and, eq, isNull, max } from 'drizzle-orm';

import { db, type Db } from '@/db/client';
import { goals, milestoneSessions, milestones, type MilestoneKind } from '@/db/schema';
import { serializeCriteria, type Criteria } from '@/features/goals/criteria';
import { newId } from '@/lib/id';
import { enqueue } from '@/sync/enqueue';

// The Expo SQLite driver runs transactions synchronously: every callback is sync and
// every statement ends in .run().
//
// A goal is synced as one unit (the goal, its milestones and their links), so any change
// to one of them marks the goal as changed and queues it for the server (see touchGoal).

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

function touchGoal(tx: Tx, goalId: string, at: Date): void {
  tx.update(goals).set({ updatedAt: at }).where(eq(goals.id, goalId)).run();
  enqueue(tx, 'goal', goalId);
}

function goalIdOf(tx: Tx, milestoneId: string): string | null {
  return tx.select({ goalId: milestones.goalId }).from(milestones).where(eq(milestones.id, milestoneId)).get()?.goalId ?? null;
}

export async function createGoal(title: string): Promise<string | null> {
  const name = title.trim();
  if (name === '') return null;
  const id = newId();
  const now = new Date();
  db.transaction((tx) => {
    const top = tx.select({ top: max(goals.position) }).from(goals).get()?.top ?? null;
    tx.insert(goals)
      .values({ id, title: name, position: (top ?? -1) + 1, createdAt: now, updatedAt: now })
      .run();
    enqueue(tx, 'goal', id);
  });
  return id;
}

export async function renameGoal(id: string, title: string): Promise<void> {
  const name = title.trim();
  if (name === '') return;
  const now = new Date();
  db.transaction((tx) => {
    tx.update(goals).set({ title: name, updatedAt: now }).where(eq(goals.id, id)).run();
    enqueue(tx, 'goal', id);
  });
}

// Soft delete: the goal and its milestones are hidden, not erased.
export function deleteGoal(id: string): void {
  const now = new Date();
  db.transaction((tx) => {
    tx.update(milestones).set({ deletedAt: now, updatedAt: now }).where(eq(milestones.goalId, id)).run();
    tx.update(goals).set({ deletedAt: now, updatedAt: now }).where(eq(goals.id, id)).run();
    enqueue(tx, 'goal', id);
  });
}

export type MilestoneInput = {
  title: string;
  kind: MilestoneKind;
  criteria: Criteria | null;
};

export async function addMilestone(goalId: string, input: MilestoneInput): Promise<void> {
  const title = input.title.trim();
  if (title === '') return;
  const now = new Date();
  db.transaction((tx) => {
    const top = tx
      .select({ top: max(milestones.position) })
      .from(milestones)
      .where(and(eq(milestones.goalId, goalId), isNull(milestones.deletedAt)))
      .get()?.top ?? null;
    tx.insert(milestones)
      .values({
        id: newId(),
        goalId,
        position: (top ?? -1) + 1,
        title,
        kind: input.kind,
        criteria: input.kind === 'measurable' && input.criteria ? serializeCriteria(input.criteria) : null,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    touchGoal(tx, goalId, now);
  });
}

export async function updateMilestone(id: string, input: MilestoneInput): Promise<void> {
  const title = input.title.trim();
  if (title === '') return;
  const now = new Date();
  const criteria =
    input.kind === 'measurable' && input.criteria ? serializeCriteria(input.criteria) : null;
  db.transaction((tx) => {
    const before = tx
      .select({ kind: milestones.kind, criteria: milestones.criteria })
      .from(milestones)
      .where(eq(milestones.id, id))
      .get();
    // Changing what a milestone asks for reopens it; the next evaluation decides again.
    // A new title alone keeps a finished milestone finished.
    const reopen = !before || before.kind !== input.kind || before.criteria !== criteria;
    tx.update(milestones)
      .set({
        title,
        kind: input.kind,
        criteria,
        ...(reopen ? { completedAt: null, completedBy: null } : {}),
        updatedAt: now,
      })
      .where(eq(milestones.id, id))
      .run();
    const goalId = goalIdOf(tx, id);
    if (goalId) touchGoal(tx, goalId, now);
  });
}

export async function deleteMilestone(id: string): Promise<void> {
  const now = new Date();
  db.transaction((tx) => {
    tx.update(milestones).set({ deletedAt: now, updatedAt: now }).where(eq(milestones.id, id)).run();
    const goalId = goalIdOf(tx, id);
    if (goalId) touchGoal(tx, goalId, now);
  });
}

// A skill milestone is completed (or reopened) by hand.
export async function setSkillCompleted(id: string, completed: boolean): Promise<void> {
  const now = new Date();
  db.transaction((tx) => {
    tx.update(milestones)
      .set({
        completedAt: completed ? now : null,
        completedBy: completed ? 'manual' : null,
        updatedAt: now,
      })
      .where(eq(milestones.id, id))
      .run();
    const goalId = goalIdOf(tx, id);
    if (goalId) touchGoal(tx, goalId, now);
  });
}

// Measurable milestones whose criteria are now met. Called by the evaluator.
export function completeAutomatically(ids: string[]): void {
  if (ids.length === 0) return;
  const now = new Date();
  db.transaction((tx) => {
    for (const id of ids) {
      const row = tx
        .select({ goalId: milestones.goalId, completedAt: milestones.completedAt })
        .from(milestones)
        .where(eq(milestones.id, id))
        .get();
      if (!row || row.completedAt !== null) continue;
      tx.update(milestones)
        .set({ completedAt: now, completedBy: 'auto', updatedAt: now })
        .where(and(eq(milestones.id, id), isNull(milestones.completedAt)))
        .run();
      touchGoal(tx, row.goalId, now);
    }
  });
}

export function setLinkedSessions(milestoneId: string, sessionIds: string[]): void {
  const now = new Date();
  db.transaction((tx) => {
    tx.delete(milestoneSessions).where(eq(milestoneSessions.milestoneId, milestoneId)).run();
    for (const sessionId of sessionIds) {
      tx.insert(milestoneSessions).values({ milestoneId, sessionId }).run();
    }
    const goalId = goalIdOf(tx, milestoneId);
    if (goalId) touchGoal(tx, goalId, now);
  });
}

export async function getLinkedSessionIds(milestoneId: string): Promise<string[]> {
  const rows = await db
    .select({ sessionId: milestoneSessions.sessionId })
    .from(milestoneSessions)
    .where(eq(milestoneSessions.milestoneId, milestoneId));
  return rows.map((r) => r.sessionId);
}
