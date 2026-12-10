import { describe, expect, it } from 'vitest';

import {
  formatRange,
  hasActiveFilters,
  matchingPreset,
  NO_FILTERS,
  presetRange,
} from '@/features/sessions/historyFilter';

const today = '2026-12-10'; // Thursday

describe('history filters', () => {
  it('knows when a filter is active', () => {
    expect(hasActiveFilters(NO_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...NO_FILTERS, query: '  ' })).toBe(false);
    expect(hasActiveFilters({ ...NO_FILTERS, query: 'a' })).toBe(true);
    expect(hasActiveFilters({ ...NO_FILTERS, categoryIds: ['c'] })).toBe(true);
    expect(hasActiveFilters({ ...NO_FILTERS, to: today })).toBe(true);
  });
  it('computes preset ranges', () => {
    expect(presetRange('week', today)).toEqual({ from: '2026-12-07', to: today });
    expect(presetRange('last7', today)).toEqual({ from: '2026-12-04', to: today });
    expect(presetRange('month', today)).toEqual({ from: '2026-12-01', to: today });
    expect(presetRange('lastMonth', today)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(presetRange('last3Months', today)).toEqual({ from: '2026-10-01', to: today });
  });
  it('wraps across a year start', () => {
    expect(presetRange('lastMonth', '2026-01-15')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(presetRange('last3Months', '2026-01-15')).toEqual({ from: '2025-11-01', to: '2026-01-15' });
  });
  it('matches presets and labels ranges', () => {
    expect(matchingPreset('2026-12-07', today, today)).toBe('week');
    expect(matchingPreset('2026-12-07', null, today)).toBeNull();
    expect(formatRange('2026-12-07', today, today)).toBe('This week');
    expect(formatRange(null, null, today)).toBe('Date');
  });
});
