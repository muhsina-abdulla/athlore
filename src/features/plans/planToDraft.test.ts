import { describe, expect, it } from 'vitest';

import { DEFAULT_SESSION_TYPES } from '@/db/defaults';
import { planToDraft } from '@/features/plans/planToDraft';
import {
  defaultItemType,
  formatTarget,
  itemCounts,
  parseTarget,
  type PlanData,
  type PlanItemData,
} from '@/features/plans/types';

let k = 0;
const newId = () => `id${k++}`;
const item = (over: Partial<PlanItemData>): PlanItemData => ({
  id: newId(),
  position: 0,
  itemType: 'exercise',
  text: 'x',
  exerciseId: null,
  target: null,
  checkedAt: 1,
  ...over,
});
const plan = (over: Partial<PlanData> = {}): PlanData => ({
  id: 'p',
  title: 'Leg day',
  plannedDate: '2026-12-20',
  categoryId: 'cat',
  durationMinutes: 75,
  doneAt: null,
  loggedSessionId: null,
  blocks: [],
  ...over,
});

describe('planToDraft', () => {
  it('logs a future plan on today and copies title, category and duration', () => {
    const f = planToDraft(plan(), { newId, today: '2026-12-10' });
    expect(f).toMatchObject({ trainingDate: '2026-12-10', trainingFocus: 'Leg day', categoryId: 'cat', durationMinutes: 75 });
    expect(planToDraft(plan({ plannedDate: '2026-12-01' }), { newId, today: '2026-12-10' }).trainingDate).toBe('2026-12-01');
  });
  it('keeps only ticked items, in position order', () => {
    const f = planToDraft(
      plan({
        blocks: [
          {
            id: 'b2', position: 1, type: 'warmup', title: 'Warm-up',
            items: [item({ itemType: 'note', text: 'jog' })],
          },
          {
            id: 'b1', position: 0, type: 'technique', title: 'Technique',
            items: [
              item({ itemType: 'technique', text: 'armbar', position: 1 }),
              item({ itemType: 'technique', text: 'unticked', checkedAt: null }),
              item({ itemType: 'drill', text: 'shrimp', position: 0 }),
            ],
          },
        ],
      }),
      { newId, today: '2026-12-10' },
    );
    expect(f.techniques).toBe('shrimp\narmbar\nWarm-up: jog');
    expect(f.sessionTypeIds).toEqual([DEFAULT_SESSION_TYPES.find((t) => t.name === 'Technique Drill')!.id]);
  });
  it('builds an exercise with one folded set row', () => {
    const f = planToDraft(
      plan({
        blocks: [
          {
            id: 'b', position: 0, type: 'strength', title: 'Strength',
            items: [
              item({ exerciseId: 'sq', text: 'Squat', target: { sets: 3, reps: 8, amount: 60, unit: 'lb' } }),
              item({ exerciseId: 'pu', text: 'Pull-up', target: { kind: 'bodyweight', amount: 5 } }),
              item({ exerciseId: 'dl', text: 'Deadlift' }),
              item({ exerciseId: null, text: 'Mystery' }),
            ],
          },
        ],
      }),
      { newId, today: '2026-12-10' },
    );
    expect(f.exercises).toHaveLength(3);
    expect(f.exercises[0]).toMatchObject({ unit: 'lb', sets: [{ reps: '8', amount: '60', count: 3 }] });
    expect(f.exercises[1].sets[0].amount).toBe('');
    expect(f.exercises[2].sets).toEqual([]);
    expect(f.techniques).toBe('Strength: Mystery');
  });
});

describe('plan helpers', () => {
  it('counts items', () => {
    expect(
      itemCounts([{ id: 'b', position: 0, type: 'note', title: '', items: [item({}), item({ checkedAt: null })] }]),
    ).toEqual({ done: 1, total: 2 });
  });
  it('picks a default item type', () => {
    expect(defaultItemType('technique')).toBe('technique');
    expect(defaultItemType('sparring')).toBe('drill');
    expect(defaultItemType('strength')).toBe('exercise');
  });
  it('parses and formats targets', () => {
    expect(parseTarget('bad')).toBeNull();
    expect(parseTarget(null)).toBeNull();
    expect(formatTarget({ sets: 3, reps: 8, amount: 60 })).toBe('3 × 8 × 60 kg');
    expect(formatTarget({ sets: 1 })).toBe('1 set');
    expect(formatTarget({ reps: 8 })).toBe('8 reps');
    expect(formatTarget({ kind: 'added_load', amount: 10, unit: 'lb' })).toBe('+10 lb');
    expect(formatTarget(null)).toBe('');
  });
});
