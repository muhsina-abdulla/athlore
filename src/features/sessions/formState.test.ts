import { describe, expect, it } from 'vitest';

import {
  canSave,
  emptyForm,
  formatAmount,
  formatDuration,
  formatSet,
  groupSets,
  hasContent,
  labelSets,
  MAX_SET_REPEAT,
  parseDraftPayload,
  setCount,
  type SetEntry,
} from '@/features/sessions/formState';

const s = (id: string, reps: string, amount: string, isTop = false): SetEntry => ({ id, reps, amount, isTop });

describe('set folding', () => {
  it('folds consecutive identical sets into a count', () => {
    const out = groupSets([s('1', '5', '60'), s('2', '5', '60'), s('3', '5', '60'), s('4', '5', '70')]);
    expect(out.map((x) => [x.id, x.count])).toEqual([
      ['1', 3],
      ['4', 1],
    ]);
  });
  it('never folds a top set', () => {
    expect(groupSets([s('1', '5', '60', true), s('2', '5', '60')])).toHaveLength(2);
    expect(groupSets([s('1', '5', '60'), s('2', '5', '60', true)])).toHaveLength(2);
  });
  it('does not fold non-adjacent identical sets and does not mutate input', () => {
    const input = [s('1', '5', '60'), s('2', '6', '60'), s('3', '5', '60')];
    expect(groupSets(input)).toHaveLength(3);
    expect(input[0].count).toBeUndefined();
  });
  it('clamps counts', () => {
    expect(setCount({})).toBe(1);
    expect(setCount({ count: 0 })).toBe(1);
    expect(setCount({ count: 999 })).toBe(MAX_SET_REPEAT);
    expect(setCount({ count: 2.9 })).toBe(2);
    expect(setCount({ count: NaN })).toBe(1);
  });
  it('labels rows with ranges', () => {
    const labels = labelSets([{ count: 1 }, { count: 3 }, { count: null }]).map((r) => r.label);
    expect(labels).toEqual(['1', '2–4', '5']);
  });
});

describe('form', () => {
  it('knows when it has content and can save', () => {
    const f = emptyForm('2026-01-01');
    expect(hasContent(f)).toBe(false);
    expect(canSave(f)).toBe(false);
    f.categoryId = 'c';
    expect(hasContent(f)).toBe(true);
    expect(canSave(f)).toBe(true);
  });
  it('parses old or broken drafts', () => {
    expect(parseDraftPayload('not json', '2026-01-02').trainingDate).toBe('2026-01-02');
    const old = parseDraftPayload('{"trainingFocus":"x"}', '2026-01-02');
    expect(old.exercises).toEqual([]);
    expect(old.sessionTypeIds).toEqual([]);
    expect(old.trainingFocus).toBe('x');
  });
  it('formats', () => {
    expect(formatDuration(null)).toBe('');
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(120)).toBe('2 hr');
    expect(formatDuration(80)).toBe('1 hr 20 min');
    expect(formatAmount('added_load', '10', 'lb')).toBe('+10 lb');
    expect(formatAmount('time', ' ')).toBe('');
    expect(formatSet('reps_weight', { reps: '8', amount: '60' })).toBe('8 × 60 kg');
    expect(formatSet('bodyweight', { reps: '12', amount: '' })).toBe('12 reps');
  });
});
