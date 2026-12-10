import { describe, expect, it } from 'vitest';

import {
  formatMeters,
  formatSeconds,
  formatSet,
  personalBests,
  scoreOf,
  summarizeExercises,
  summarizeOne,
  trendText,
  type ExerciseSetFact,
} from '@/features/analytics/exerciseHistory';

let n = 0;
const set = (over: Partial<ExerciseSetFact>): ExerciseSetFact => ({
  exerciseId: 'sq',
  exerciseName: 'Squat',
  sessionId: 's1',
  sessionExerciseId: 'se1',
  trainingDate: '2026-01-01',
  setId: `set${n++}`,
  position: 0,
  kind: 'reps_weight',
  isTop: false,
  reps: 5,
  weight: 100,
  weightUnit: 'kg',
  addedLoad: null,
  durationSeconds: null,
  distanceMeters: null,
  ...over,
});

describe('formatting', () => {
  it('formats times, distances and sets', () => {
    expect(formatSeconds(90)).toBe('1:30');
    expect(formatSeconds(5)).toBe('0:05');
    expect(formatMeters(400)).toBe('400 m');
    expect(formatMeters(1500)).toBe('1.5 km');
    expect(formatSet(set({}))).toBe('5 × 100 kg');
    expect(formatSet(set({ kind: 'added_load', addedLoad: 10, weight: null }))).toBe('+10 kg × 5');
    expect(formatSet(set({ kind: 'bodyweight', weight: null }))).toBe('5 reps');
    expect(formatSet(set({ kind: 'time', durationSeconds: 75, reps: null }))).toBe('1:15');
    expect(formatSet(set({ kind: 'distance', reps: null, distanceMeters: null }))).toBe('–');
  });
  it('scores by kind', () => {
    expect(scoreOf(set({}))).toBe(100);
    expect(scoreOf(set({ kind: 'bodyweight' }))).toBe(5);
  });
});

describe('personal bests', () => {
  it('never mixes kg and lb', () => {
    const bests = personalBests([
      set({ weight: 100, weightUnit: 'kg' }),
      set({ weight: 300, weightUnit: 'lb' }),
      set({ weight: 90, weightUnit: 'kg' }),
    ]);
    expect(bests).toHaveLength(2);
    expect(bests.map((b) => b.weight).sort()).toEqual([100, 300]);
  });
  it('keeps the first set on a tie and prefers more reps', () => {
    const a = set({ trainingDate: '2026-01-01', reps: 5 });
    const b = set({ trainingDate: '2026-01-02', reps: 5 });
    expect(personalBests([b, a])[0].setId).toBe(a.setId);
    const c = set({ trainingDate: '2026-01-03', reps: 8 });
    expect(personalBests([a, c])[0].setId).toBe(c.setId);
  });
  it('skips sets without a score', () => {
    expect(personalBests([set({ weight: null })])).toEqual([]);
  });
});

describe('summaries', () => {
  const mk = (day: number, weight: number) =>
    set({
      sessionId: `s${day}`,
      sessionExerciseId: `se${day}`,
      trainingDate: `2026-01-0${day}`,
      weight,
    });
  it('folds identical neighbouring sets and orders newest first', () => {
    const facts = [
      set({ position: 0, weight: 60 }),
      set({ position: 1, weight: 60 }),
      set({ position: 2, weight: 60 }),
      mk(2, 70),
    ];
    const [s] = summarizeExercises(facts);
    expect(s.sessions).toBe(2);
    expect(s.entries[0].trainingDate).toBe('2026-01-02');
    expect(s.entries[1].rows[0]).toMatchObject({ count: 3 });
    expect(s.lastDate).toBe('2026-01-02');
  });
  it('needs three sessions for a trend', () => {
    expect(summarizeOne([mk(1, 60), mk(2, 70)], 'sq')?.trend).toBeNull();
    const t = summarizeOne([mk(1, 60), mk(2, 70), mk(3, 80)], 'sq')?.trend;
    expect(t).toMatchObject({ direction: 'up', sessions: 3 });
    expect(trendText(t!)).toMatch(/up from 5 × 60 kg to 5 × 80 kg/);
    expect(summarizeOne([], 'x')).toBeNull();
  });
});
