import { describe, expect, it } from 'vitest';

import { cleanCoachName, hasCoach, splitCoachNames, toggleCoach } from '@/features/coaches/names';

describe('coach names', () => {
  it('splits and trims', () => {
    expect(splitCoachNames(' Ann ,Bob,, ')).toEqual(['Ann', 'Bob']);
    expect(splitCoachNames('')).toEqual([]);
  });
  it('matches case-insensitively', () => {
    expect(hasCoach('Ann, Bob', 'bob')).toBe(true);
    expect(hasCoach('Ann', 'Bo')).toBe(false);
  });
  it('toggles on and off', () => {
    expect(toggleCoach('Ann', 'Bob')).toBe('Ann, Bob');
    expect(toggleCoach('Ann, Bob', 'ANN')).toBe('Bob');
    expect(toggleCoach('', 'Ann')).toBe('Ann');
  });
  it('removes the separator from a name', () => {
    expect(cleanCoachName('  Ann,  Lee ')).toBe('Ann Lee');
  });
});
