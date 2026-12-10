import { describe, expect, it } from 'vitest';

import { computeDurationTrend, durationBuckets, summarizeDuration } from '@/features/analytics/durationTrend';
import {
  computeStats,
  formatHours,
  monthLabel,
  rangeStart,
  shareSummary,
  type StatFact,
} from '@/features/analytics/stats';

const f = (id: string, trainingDate: string, extra: Partial<StatFact> = {}): StatFact => ({
  id,
  trainingDate,
  categoryName: 'Boxing',
  durationMinutes: 60,
  rating: null,
  typeNames: [],
  ...extra,
});

const today = '2026-12-10'; // Thursday; week starts 2026-12-07

describe('computeStats', () => {
  const facts = [
    f('1', '2026-12-08', { rating: 8, typeNames: ['Sparring'] }),
    f('2', '2026-12-08', { categoryName: 'Grappling', rating: 6 }),
    f('3', '2026-12-01', { durationMinutes: null }),
    f('4', '2026-12-20'), // future, ignored
    f('5', '2026-10-01'), // outside 4 weeks
  ];
  it('keeps sessions and training days apart', () => {
    const s = computeStats(facts, '4w', today);
    expect(s.sessions).toBe(3);
    expect(s.trainingDays).toBe(2);
    expect(s.withDuration).toBe(2);
    expect(s.totalMinutes).toBe(120);
    expect(s.averageRating).toBe(7);
  });
  it('computes range start', () => {
    expect(rangeStart('4w', today)).toBe('2026-11-16');
    expect(rangeStart('all', today)).toBeNull();
  });
  it('shares by category with fallbacks', () => {
    const s = computeStats(facts, '4w', today);
    expect(s.byCategory.map((c) => [c.name, c.sessions])).toEqual([
      ['Boxing', 2],
      ['Grappling', 1],
    ]);
    expect(s.byType.map((c) => c.name).sort()).toEqual(['No session type', 'Sparring']);
  });
  it('counts streaks and tolerates an empty current week', () => {
    const a = computeStats([f('a', '2026-11-30'), f('b', '2026-11-24')], '4w', today);
    expect(a.streakWeeks).toBe(2);
    expect(a.weeks).toHaveLength(4);
    const b = computeStats([f('a', '2026-12-08'), f('b', '2026-11-30')], '4w', today);
    expect(b.streakWeeks).toBe(2);
  });
  it('handles no data', () => {
    const s = computeStats([], 'all', today);
    expect(s).toMatchObject({ sessions: 0, averageMinutes: null, averageRating: null, streakWeeks: 0 });
    expect(s.weeks).toHaveLength(12);
  });
  it('formats', () => {
    expect(formatHours(90)).toBe('1.5');
    expect(formatHours(120)).toBe('2');
    expect(monthLabel('2026-11', today)).toBe('November');
    expect(monthLabel('2025-11', today, true)).toBe('Nov 2025');
    expect(shareSummary([{ name: 'Boxing', sessions: 4, trainingDays: 3, minutes: 0 }], 7)).toBe(
      'Only Boxing · 4 of 7 sessions',
    );
    expect(shareSummary([], 0)).toBe('');
  });
});

describe('durationTrend', () => {
  it('buckets weekly minutes and ignores missing durations', () => {
    const { unit, buckets } = durationBuckets(
      [
        f('1', '2026-12-08'),
        f('2', '2026-12-09', { durationMinutes: null }),
        f('3', '2026-11-20', { durationMinutes: 30 }),
      ],
      '4w',
      today,
    );
    expect(unit).toBe('week');
    expect(buckets.map((b) => b.minutes)).toEqual([30, 0, 0, 60]);
  });
  it('buckets months for all time and is empty without data', () => {
    expect(durationBuckets([], 'all', today).buckets).toEqual([]);
    const { buckets } = durationBuckets([f('1', '2026-10-05'), f('2', '2026-12-02')], 'all', today);
    expect(buckets.map((b) => b.start)).toEqual(['2026-10-01', '2026-11-01', '2026-12-01']);
  });
  it('summarises, mentioning change only when clear', () => {
    const b = (m: number) => ({ start: 'x', minutes: m });
    expect(summarizeDuration('week', [b(0), b(0)])).toBeNull();
    expect(summarizeDuration('week', [b(60), b(60)])).toBe('1 hour a week on average over the last 2 weeks.');
    expect(summarizeDuration('week', [b(120), b(120)], 120)).toContain('up from 1 a week in the 2 weeks before');
    expect(summarizeDuration('week', [b(60), b(60)], 124)).not.toContain('from');
  });
  it('compares with the previous period', () => {
    const facts = [f('1', '2026-12-08', { durationMinutes: 240 }), f('2', '2026-11-25', { durationMinutes: 60 })];
    const t = computeDurationTrend(facts, '4w', today);
    expect(t.buckets).toHaveLength(4);
    expect(t.summary).toMatch(/average over the last 4 weeks/);
  });
});
