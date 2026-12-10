// Which muscle groups an active limitation asks to spare. Pure, so it can be tested.

type SparingLimitation = { area: string; muscleGroups: string[]; endedOn: string | null };

// The areas (lower-case) whose active limitation spares this muscle group.
export function sparingAreas(group: string, limitations: readonly SparingLimitation[]): string[] {
  return limitations
    .filter((l) => !l.endedOn && l.muscleGroups.includes(group))
    .map((l) => l.area.trim().toLowerCase())
    .filter((a) => a !== '');
}

// Groups in their given order, except spared ones go to the end (order kept within
// each part). Nothing is removed: the athlete decides.
export function orderBySparing<T extends { name: string }>(
  groups: readonly T[],
  limitations: readonly SparingLimitation[],
): (T & { sparing: string | null })[] {
  const tagged = groups.map((g) => {
    const areas = sparingAreas(g.name, limitations);
    return { ...g, sparing: areas.length > 0 ? `Sparing for your ${areas.join(' and ')}` : null };
  });
  return [...tagged.filter((g) => !g.sparing), ...tagged.filter((g) => g.sparing)];
}
