import { describe, expect, it } from 'vitest';

import {
  describeCriteria,
  describeProgress,
  parseCriteria,
  progressOf,
  serializeCriteria,
  type Criteria,
  type SessionFact,
} from '@/features/goals/criteria';
import {
  completionNote,
  daysBetween,
  describeDuration,
  paceNote,
  weeksAtCurrentPace,
} from '@/features/goals/milestoneStats';

const fact = (
  id: string,
  trainingDate: string,
  categoryId: string | null,
  durationMinutes: number | null,
): SessionFact => ({ id, trainingDate, categoryId, durationMinutes });
const base: Criteria = { metric: 'sessions', target: 3, categoryId: null, since: null };

describe('progressOf', () => {
  const facts = [
    fact('1', '2026-01-01', 'a', 60),
    fact('2', '2026-01-01', 'b', 30),
    fact('3', '2026-01-05', 'a', null),
  ];
  it('counts sessions and meets the target', () => {
    expect(progressOf(base, facts)).toMatchObject({ current: 3, target: 3, fraction: 1, met: true });
  });
  it('counts training days, not sessions', () => {
    expect(progressOf({ ...base, metric: 'training_days' }, facts).current).toBe(2);
  });
  it('sums hours ignoring missing durations', () => {
    expect(progressOf({ ...base, metric: 'hours', target: 2 }, facts)).toMatchObject({
      current: 1.5,
      fraction: 0.75,
      met: false,
    });
  });
  it('filters by category and since', () => {
    expect(progressOf({ ...base, categoryId: 'a' }, facts).current).toBe(2);
    expect(progressOf({ ...base, since: '2026-01-02' }, facts).current).toBe(1);
  });
  it('treats a zero target as met', () => {
    expect(progressOf({ ...base, target: 0 }, [])).toMatchObject({ fraction: 1, met: true });
  });
});

describe('criteria json', () => {
  it('round-trips', () => {
    const c: Criteria = { metric: 'hours', target: 10, categoryId: 'x', since: '2026-01-01' };
    expect(parseCriteria(serializeCriteria(c))).toEqual(c);
  });
  it('rejects bad input', () => {
    expect(parseCriteria(null)).toBeNull();
    expect(parseCriteria('nope')).toBeNull();
    expect(parseCriteria('{"metric":"x","target":3}')).toBeNull();
    expect(parseCriteria('{"metric":"sessions","target":0}')).toBeNull();
  });
  it('describes', () => {
    expect(describeCriteria(base, 'Boxing')).toBe('3 sessions of Boxing');
    expect(describeCriteria({ ...base, metric: 'hours', target: 1 }, null)).toBe('1 hour');
    expect(describeProgress(base, progressOf(base, []))).toBe('0 of 3 sessions');
  });
});

describe('milestoneStats', () => {
  it('counts calendar days', () => {
    expect(daysBetween(new Date(2026, 0, 1, 23), new Date(2026, 0, 2, 1))).toBe(1);
    expect(daysBetween(new Date(2026, 0, 2), new Date(2026, 0, 1))).toBe(0);
  });
  it('describes durations', () => {
    expect(describeDuration(1)).toBe('1 day');
    expect(describeDuration(20)).toBe('3 weeks');
    expect(describeDuration(100)).toBe('3 months');
  });
  it('writes a completion note', () => {
    expect(completionNote(new Date(), null)).toBeNull();
    expect(completionNote(new Date(2026, 0, 1), new Date(2026, 0, 1))).toMatch(/same day/);
    expect(completionNote(new Date(2026, 0, 1), new Date(2026, 0, 6))).toBe('Took 5 days from when you set it.');
  });
  it('estimates pace only with enough data', () => {
    const today = '2026-02-28';
    const crit: Criteria = { metric: 'sessions', target: 20, categoryId: null, since: null };
    const few = [fact('1', '2026-02-20', null, 60), fact('2', '2026-02-21', null, 60)];
    expect(weeksAtCurrentPace(crit, few, today)).toBeNull();
    const enough = [...few, fact('3', '2026-02-22', null, 60), fact('4', '2026-02-23', null, 60)];
    // 4 sessions in 4 weeks = 1 a week; 16 left
    expect(weeksAtCurrentPace(crit, enough, today)).toBe(16);
    expect(weeksAtCurrentPace({ ...crit, target: 2 }, enough, today)).toBeNull();
    expect(paceNote(1)).toMatch(/1 week to go/);
    expect(paceNote(null)).toBeNull();
  });
});
