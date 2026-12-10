import { asc, eq, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { db } from '@/db/client';
import { drafts, planBlocks, planItems, plans } from '@/db/schema';
import { parseTarget, type PlanBlockData, type PlanData } from '@/features/plans/types';

// Every hook here is live: screens update when rows change.

export type PlanSummary = {
  id: string;
  title: string;
  plannedDate: string;
  categoryId: string | null;
  durationMinutes: number | null;
  doneAt: number | null;
  loggedSessionId: string | null;
  done: number;
  total: number;
};

// All plans that are not deleted, soonest first, with how many items are ticked.
export function usePlanSummaries(): PlanSummary[] {
  const { data: planRows } = useLiveQuery(
    db
      .select()
      .from(plans)
      .where(isNull(plans.deletedAt))
      .orderBy(asc(plans.plannedDate), asc(plans.createdAt)),
  );
  const { data: itemRows } = useLiveQuery(
    db
      .select({ planId: planBlocks.planId, checkedAt: planItems.checkedAt })
      .from(planItems)
      .innerJoin(planBlocks, eq(planItems.blockId, planBlocks.id)),
  );
  return useMemo(() => {
    const counts = new Map<string, { done: number; total: number }>();
    for (const row of itemRows) {
      const c = counts.get(row.planId) ?? { done: 0, total: 0 };
      c.total += 1;
      if (row.checkedAt !== null) c.done += 1;
      counts.set(row.planId, c);
    }
    return planRows.map((p) => ({
      id: p.id,
      title: p.title,
      plannedDate: p.plannedDate,
      categoryId: p.categoryId,
      durationMinutes: p.durationMinutes,
      doneAt: p.doneAt?.getTime() ?? null,
      loggedSessionId: p.loggedSessionId,
      ...(counts.get(p.id) ?? { done: 0, total: 0 }),
    }));
  }, [planRows, itemRows]);
}

// One plan with its blocks and items. Null while loading or when it is gone.
export function usePlan(id: string): PlanData | null {
  const { data: planRows } = useLiveQuery(db.select().from(plans).where(eq(plans.id, id)), [id]);
  const { data: blockRows } = useLiveQuery(
    db.select().from(planBlocks).where(eq(planBlocks.planId, id)).orderBy(asc(planBlocks.position)),
    [id],
  );
  const { data: itemRows } = useLiveQuery(
    db
      .select({ item: planItems })
      .from(planItems)
      .innerJoin(planBlocks, eq(planItems.blockId, planBlocks.id))
      .where(eq(planBlocks.planId, id))
      .orderBy(asc(planItems.position)),
    [id],
  );

  return useMemo(() => {
    const plan = planRows[0];
    if (!plan || plan.deletedAt !== null) return null;
    const blocks: PlanBlockData[] = blockRows.map((b) => ({
      id: b.id,
      position: b.position,
      type: b.type,
      title: b.title,
      items: itemRows
        .filter((r) => r.item.blockId === b.id)
        .map(({ item }) => ({
          id: item.id,
          position: item.position,
          itemType: item.itemType,
          text: item.text,
          exerciseId: item.exerciseId,
          target: parseTarget(item.target),
          checkedAt: item.checkedAt?.getTime() ?? null,
        })),
    }));
    return {
      id: plan.id,
      title: plan.title,
      plannedDate: plan.plannedDate,
      categoryId: plan.categoryId,
      durationMinutes: plan.durationMinutes,
      doneAt: plan.doneAt?.getTime() ?? null,
      loggedSessionId: plan.loggedSessionId,
      blocks,
    };
  }, [planRows, blockRows, itemRows]);
}

// True while a draft with this id exists. Live: deleting the draft in Log updates it.
export function useDraftExists(sessionId: string | null): boolean {
  const { data } = useLiveQuery(
    db
      .select({ id: drafts.sessionId })
      .from(drafts)
      .where(eq(drafts.sessionId, sessionId ?? '')),
    [sessionId],
  );
  return sessionId !== null && data.length > 0;
}
