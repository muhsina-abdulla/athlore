import { router } from 'expo-router';

import { planToDraft } from '@/features/plans/planToDraft';
import { setLoggedSession } from '@/features/plans/repo';
import type { PlanData } from '@/features/plans/types';
import { getDraft, saveDraft } from '@/features/sessions/repo';
import { todayKey } from '@/lib/dates';
import { newId } from '@/lib/id';

// "Finish training": turns the ticked items into a draft and opens it in the Log screen.
// Nothing is submitted; the athlete adds rating and mood and saves. Saving the session
// marks the plan done (see saveSession). If a draft from this plan is still waiting, it
// opens instead of being replaced.
export async function finishPlan(plan: PlanData): Promise<void> {
  if (plan.loggedSessionId && (await getDraft(plan.loggedSessionId))) {
    router.push({ pathname: '/log', params: { draftId: plan.loggedSessionId } });
    return;
  }
  const sessionId = newId();
  await saveDraft(sessionId, false, planToDraft(plan, { newId, today: todayKey() }));
  await setLoggedSession(plan.id, sessionId);
  router.push({ pathname: '/log', params: { draftId: sessionId } });
}
