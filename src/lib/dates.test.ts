import { describe, expect, it } from 'vitest';

import { addDays, formatDateRow, formatDayInline, todayKey, fromDateKey, monthDays, toDateKey, weekStartKey } from '@/lib/dates';

describe('dates', () => {
  it('round-trips keys without UTC shifts', () => {
    expect(toDateKey(fromDateKey('2026-03-08'))).toBe('2026-03-08');
    expect(toDateKey(fromDateKey('2026-11-01'))).toBe('2026-11-01');
  });
  it('adds days across month and year ends', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
  });
  it('starts the week on Monday', () => {
    expect(weekStartKey('2026-12-10')).toBe('2026-12-07'); // Thursday
    expect(weekStartKey('2026-12-07')).toBe('2026-12-07');
    expect(weekStartKey('2026-12-13')).toBe('2026-12-07'); // Sunday
  });
  it('pads a month grid Monday-first', () => {
    const days = monthDays(2026, 11); // December 2026 starts on Tuesday
    expect(days.slice(0, 2)).toEqual([null, '2026-12-01']);
    expect(days.filter((d) => d !== null)).toHaveLength(31);
  });
  it('formats a date row with a weekday', () => {
    expect(formatDateRow('2020-01-15')).toBe('Wed, January 15, 2020');
  });
});

describe('formatDayInline', () => {
  it('lower-cases today and yesterday for mid-sentence use', () => {
    expect(formatDayInline(todayKey())).toBe('today');
    expect(formatDayInline(addDays(todayKey(), -1))).toBe('yesterday');
  });
  it('leaves other dates alone', () => {
    expect(formatDayInline('2020-03-02')).toBe('Mon, Mar 2');
  });
});
