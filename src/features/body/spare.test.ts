import { describe, expect, it } from 'vitest';

import { orderBySparing, sparingAreas } from './spare';

const knee = { area: 'Knee', muscleGroups: ['Legs'], endedOn: null };
const ended = { area: 'Shoulder', muscleGroups: ['Shoulders'], endedOn: '2026-01-01' };

describe('orderBySparing', () => {
  const groups = [{ name: 'Chest' }, { name: 'Legs' }, { name: 'Shoulders' }, { name: 'Back' }];

  it('moves spared groups to the end and labels them', () => {
    const out = orderBySparing(groups, [knee, ended]);
    expect(out.map((g) => g.name)).toEqual(['Chest', 'Shoulders', 'Back', 'Legs']);
    expect(out[3].sparing).toBe('Sparing for your knee');
    expect(out[0].sparing).toBeNull();
  });

  it('keeps everything when no limitation applies', () => {
    expect(orderBySparing(groups, []).map((g) => g.name)).toEqual(groups.map((g) => g.name));
  });

  it('ignores ended limitations', () => {
    expect(sparingAreas('Shoulders', [ended])).toEqual([]);
  });
});
