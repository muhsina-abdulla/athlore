import { planToDraft } from '@/features/plans/planToDraft';
import { setLoggedSession } from '@/features/plans/repo';
import type { PlanData } from '@/features/plans/types';
import { getDraft, saveDraft } from '@/features/sessions/repo';
import type { SessionForm } from '@/features/sessions/formState';
import { todayKey } from '@/lib/dates';
import { newId } from '@/lib/id';

export type PreparedFinish = { sessionId: string; form: SessionForm };

// "Finish training", step one: the draft for this plan. If one from this plan is still
// waiting (and still exists), it is reused with the athlete's own edits; otherwise a fresh
// one is made from the ticked items and linked to the plan. Nothing is submitted here:
// saving goes through saveSession, which also marks the plan done.
export async function prepareFinish(plan: PlanData): Promise<PreparedFinish> {
  if (plan.loggedSessionId) {
    const draft = await getDraft(plan.loggedSessionId);
    if (draft) return { sessionId: plan.loggedSessionId, form: draft.form };
  }
  const sessionId = newId();
  const form = planToDraft(plan, { newId, today: todayKey() });
  await saveDraft(sessionId, false, form);
  await setLoggedSession(plan.id, sessionId);
  return { sessionId, form };
}
