import { DEFAULT_SESSION_TYPES } from '@/db/defaults';
import type { PlanBlockType, SetKind } from '@/db/schema';
import { emptyForm, type ExerciseEntry, type SessionForm } from '@/features/sessions/formState';
import type { PlanData, PlanItemData } from '@/features/plans/types';

// Pure: no database, no React Native. Turns the CHECKED items of a plan into the form
// the Log screen uses, so "Finish training" only has to be confirmed (rating, mood, Save).

const typeId = (name: string) => DEFAULT_SESSION_TYPES.find((t) => t.name === name)?.id ?? null;

// Which default session type a checked block stands for, where one matches.
const BLOCK_SESSION_TYPE: Partial<Record<PlanBlockType, string | null>> = {
  technique: typeId('Technique Drill'),
  drill: typeId('Technique Drill'),
  sparring: typeId('Sparring'),
  conditioning: typeId('Cardio/Games'),
};

type Options = {
  // Makes ids for exercises and sets (the caller passes newId from lib/id).
  newId: () => string;
  // 'YYYY-MM-DD'. A plan for a later day is logged on today, never in the future.
  today: string;
};

function amountText(kind: SetKind, amount: number | undefined): string {
  if (amount === undefined) return '';
  return kind === 'bodyweight' ? '' : String(amount);
}

// Planned minutes, or the span between the first and last tick if that is shorter.
export function draftDuration(planned: number | null, checkTimes: number[]): number | null {
  if (checkTimes.length < 2) return planned;
  const span = Math.ceil((Math.max(...checkTimes) - Math.min(...checkTimes)) / 60000);
  if (span <= 0) return planned;
  return planned === null ? span : Math.min(planned, span);
}

export function planToDraft(plan: PlanData, { newId, today }: Options): SessionForm {
  const form = emptyForm(plan.plannedDate < today ? plan.plannedDate : today);
  form.categoryId = plan.categoryId;
  form.trainingFocus = plan.title;

  const typeIds = new Set<string>();
  const exercises: ExerciseEntry[] = [];
  const techniques: string[] = [];
  const checkTimes: number[] = [];

  const blocks = [...plan.blocks].sort((a, b) => a.position - b.position);
  for (const block of blocks) {
    const items: PlanItemData[] = [...block.items]
      .sort((a, b) => a.position - b.position)
      .filter((item) => item.checkedAt !== null);
    if (items.length === 0) continue;

    const sessionType = BLOCK_SESSION_TYPE[block.type];
    if (sessionType) typeIds.add(sessionType);

    for (const item of items) {
      if (item.checkedAt !== null) checkTimes.push(item.checkedAt);
      if (item.itemType === 'exercise' && item.exerciseId) {
        const kind: SetKind = item.target?.kind ?? 'reps_weight';
        const sets = item.target?.sets;
        const reps = item.target?.reps;
        const hasTarget = sets !== undefined || reps !== undefined || item.target?.amount !== undefined;
        exercises.push({
          id: newId(),
          exerciseId: item.exerciseId,
          name: item.text,
          kind,
          notes: '',
          // One row for the planned sets, editable afterwards. A set row with nothing
          // in it is dropped on save, so a target-less exercise stays just a name.
          sets: hasTarget
            ? [
                {
                  id: newId(),
                  reps: reps !== undefined ? String(reps) : '',
                  amount: amountText(kind, item.target?.amount),
                  isTop: false,
                  count: sets !== undefined && sets > 1 ? sets : 1,
                },
              ]
            : [],
        });
      } else if (item.itemType === 'technique' || item.itemType === 'drill') {
        techniques.push(item.text);
      }
    }
  }

  form.sessionTypeIds = [...typeIds];
  form.exercises = exercises;
  form.techniques = techniques.join('\n');
  form.durationMinutes = draftDuration(plan.durationMinutes, checkTimes);
  return form;
}
