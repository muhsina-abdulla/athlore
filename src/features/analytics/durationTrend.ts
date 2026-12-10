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

// "About 1.5 hours a week over the last 11 full weeks, up from 1 hour earlier on."
// The week or month in progress is left out of the average, so a Monday doesn't read as
// a drop. The comparison is the first half of the period against the second half and
// is only mentioned when the change is clear.
export function summarizeDuration(
  unit: 'week' | 'month',
  buckets: DurationBucket[],
): string | null {
  const full = buckets.length >= 3 ? buckets.slice(0, -1) : buckets;
  const total = full.reduce((s, b) => s + b.minutes, 0);
  if (total === 0 || full.length < 2) return null;

  const avg = total / full.length;
  const per = unit === 'week' ? 'a week' : 'a month';
  const span =
    full.length === buckets.length
      ? `the last ${full.length} ${unit}s`
      : `the last ${full.length} full ${unit}s`;
  let text = `About ${hoursText(avg)} ${per} over ${span}`;

  if (full.length >= 4) {
    const half = Math.floor(full.length / 2);
    const early = full.slice(0, half).reduce((s, b) => s + b.minutes, 0) / half;
    const late = full.slice(-half).reduce((s, b) => s + b.minutes, 0) / half;
    const diff = late - early;
    if (early > 0 && Math.abs(diff) >= 15 && Math.abs(diff) / early >= 0.2) {
      text += `, ${diff > 0 ? 'up' : 'down'} from ${hoursText(early)} earlier on`;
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
  return { unit, buckets, summary: summarizeDuration(unit, buckets) };
}
