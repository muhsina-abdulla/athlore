import { addDays, fromDateKey, toDateKey, weekStartKey } from '@/lib/dates';
import { formatHours, type RangeKey, type StatFact } from '@/features/analytics/stats';

// Hours trained per week (per month for all time). Analysis only: worked out from the
// logged sessions by training date. Sessions without a duration add nothing. Pure, no
// React Native, so it can be tested in node.

export type DurationBucket = {
  // First day of the week or month ('YYYY-MM-DD').
  start: string;
  minutes: number;
};

export type DurationTrend = {
  unit: 'week' | 'month';
  buckets: DurationBucket[];
  // One quiet sentence, or null when there is too little to say.
  summary: string | null;
};

const WEEKS: Record<Exclude<RangeKey, 'all'>, number> = { '4w': 4, '12w': 12 };
const ALL_TIME_MONTHS = 12;

function monthStart(key: string): string {
  return `${key.slice(0, 7)}-01`;
}

function addMonths(key: string, n: number): string {
  const d = fromDateKey(key);
  return toDateKey(new Date(d.getFullYear(), d.getMonth() + n, 1));
}

export function durationBuckets(
  facts: StatFact[],
  range: RangeKey,
  today: string,
): { unit: 'week' | 'month'; buckets: DurationBucket[] } {
  const counted = facts.filter((f) => f.trainingDate <= today && f.durationMinutes !== null);

  if (range !== 'all') {
    const thisWeek = weekStartKey(today);
    const n = WEEKS[range];
    const buckets = Array.from({ length: n }, (_, i) => {
      const start = addDays(thisWeek, -(n - 1 - i) * 7);
      const end = addDays(start, 6);
      const minutes = counted
        .filter((f) => f.trainingDate >= start && f.trainingDate <= end)
        .reduce((s, f) => s + (f.durationMinutes ?? 0), 0);
      return { start, minutes };
    });
    return { unit: 'week', buckets };
  }

  // All time: months from the first session (at most the last 12) to this month.
  const thisMonth = monthStart(today);
  if (counted.length === 0) return { unit: 'month', buckets: [] };
  const first = counted.reduce((a, f) => (f.trainingDate < a ? f.trainingDate : a), today);
  let start = monthStart(first);
  const earliestShown = addMonths(thisMonth, -(ALL_TIME_MONTHS - 1));
  if (start < earliestShown) start = earliestShown;
  const buckets: DurationBucket[] = [];
  for (let m = start; m <= thisMonth; m = addMonths(m, 1)) {
    const prefix = m.slice(0, 7);
    const minutes = counted
      .filter((f) => f.trainingDate.startsWith(prefix))
      .reduce((s, f) => s + (f.durationMinutes ?? 0), 0);
    buckets.push({ start: m, minutes });
  }
  return { unit: 'month', buckets };
}

const hoursText = (minutes: number) => {
  const rounded = Math.round(minutes / 6) * 6;
  return `${formatHours(rounded)} ${rounded === 60 ? 'hour' : 'hours'}`;
};

// "1.4 hours a week on average over the last 12 weeks, down from 2.7 a week in the 12
// weeks before." Every week or month shown counts, including the one in progress.
// `previousMinutes` is the total of the same number of weeks or months just before the
// chart (null when that period isn't fully covered). The comparison is only mentioned
// when the change is clear.
export function summarizeDuration(
  unit: 'week' | 'month',
  buckets: DurationBucket[],
  previousMinutes: number | null = null,
): string | null {
  const n = buckets.length;
  const total = buckets.reduce((s, b) => s + b.minutes, 0);
  if (total === 0 || n < 2) return null;

  const avg = total / n;
  const per = unit === 'week' ? 'a week' : 'a month';
  const period = `${n} ${unit}s`;
  let text = `${hoursText(avg)} ${per} on average over the last ${period}`;

  if (previousMinutes !== null && previousMinutes > 0) {
    const before = previousMinutes / n;
    const diff = avg - before;
    if (Math.abs(diff) >= 15 && Math.abs(diff) / before >= 0.2) {
      const [num] = hoursText(before).split(' ');
      text += `, ${diff > 0 ? 'up' : 'down'} from ${num} ${per} in the ${period} before`;
    }
  }
  return `${text}.`;
}

export function computeDurationTrend(
  facts: StatFact[],
  range: RangeKey,
  today: string,
): DurationTrend {
  const { unit, buckets } = durationBuckets(facts, range, today);
  let previous: number | null = null;
  const full = range === 'all' ? ALL_TIME_MONTHS : WEEKS[range];
  // Only compare when the chart shows the whole period, so both sides are equal length.
  if (buckets.length === full) {
    const first = buckets[0].start;
    const from = unit === 'week' ? addDays(first, -full * 7) : addMonths(first, -full);
    const until = addDays(first, -1);
    previous = facts
      .filter((f) => f.durationMinutes !== null && f.trainingDate >= from && f.trainingDate <= until)
      .reduce((s, f) => s + (f.durationMinutes ?? 0), 0);
  }
  return { unit, buckets, summary: summarizeDuration(unit, buckets, previous) };
}
