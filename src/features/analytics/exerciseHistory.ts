// Per-exercise history: recent sets, personal bests and a small trend. Pure, no React
// Native. Values stay exactly as recorded; kg and lb are never converted or mixed, so
// each unit has its own best.

export type SetKind = 'reps_weight' | 'added_load' | 'bodyweight' | 'time' | 'distance';

export type ExerciseSetFact = {
  exerciseId: string;
  exerciseName: string;
  sessionId: string;
  sessionExerciseId: string;
  trainingDate: string;
  setId: string;
  position: number;
  kind: SetKind;
  isTop: boolean;
  reps: number | null;
  weight: number | null;
  weightUnit: 'kg' | 'lb' | null;
  addedLoad: number | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
};

// Comparable sets share a key: the kind, and the unit for weights.
export function groupKey(s: ExerciseSetFact): string {
  if (s.kind === 'reps_weight' || s.kind === 'added_load') return `${s.kind}:${s.weightUnit ?? ''}`;
  return s.kind;
}

// The number a set is judged by, or null when it has nothing to compare.
export function scoreOf(s: ExerciseSetFact): number | null {
  switch (s.kind) {
    case 'reps_weight':
      return s.weight;
    case 'added_load':
      return s.addedLoad;
    case 'bodyweight':
      return s.reps;
    case 'time':
      return s.durationSeconds;
    case 'distance':
      return s.distanceMeters;
  }
}

const trim = (n: number) => String(Number.isInteger(n) ? n : Math.round(n * 100) / 100);

export function formatSeconds(total: number): string {
  const m = Math.floor(total / 60);
  const s = Math.round(total % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatMeters(m: number): string {
  return m >= 1000 ? `${trim(m / 1000)} km` : `${trim(m)} m`;
}

// One set as recorded: "8 × 60 kg", "+10 kg × 5", "12 reps", "1:30", "400 m".
export function formatSet(s: ExerciseSetFact): string {
  const unit = s.weightUnit ?? '';
  const withUnit = (n: number) => (unit ? `${trim(n)} ${unit}` : trim(n));
  switch (s.kind) {
    case 'reps_weight':
      if (s.weight !== null && s.reps !== null) return `${s.reps} × ${withUnit(s.weight)}`;
      if (s.weight !== null) return withUnit(s.weight);
      return s.reps !== null ? `${s.reps} reps` : '–';
    case 'added_load':
      if (s.addedLoad !== null && s.reps !== null) return `+${withUnit(s.addedLoad)} × ${s.reps}`;
      if (s.addedLoad !== null) return `+${withUnit(s.addedLoad)}`;
      return s.reps !== null ? `${s.reps} reps` : '–';
    case 'bodyweight':
      return s.reps !== null ? `${s.reps} reps` : '–';
    case 'time':
      return s.durationSeconds !== null ? formatSeconds(s.durationSeconds) : '–';
    case 'distance':
      return s.distanceMeters !== null ? formatMeters(s.distanceMeters) : '–';
  }
}

// Is `a` better than `b`? Same group only. Ties on the number go to more reps.
function better(a: ExerciseSetFact, b: ExerciseSetFact): boolean {
  const sa = scoreOf(a);
  const sb = scoreOf(b);
  if (sa === null) return false;
  if (sb === null) return true;
  if (sa !== sb) return sa > sb;
  return a.kind !== 'bodyweight' && (a.reps ?? 0) > (b.reps ?? 0);
}

const byTime = (a: ExerciseSetFact, b: ExerciseSetFact) =>
  a.trainingDate.localeCompare(b.trainingDate) || a.position - b.position;

// The best set of each comparable group. On a tie the first time it was reached wins.
export function personalBests(sets: ExerciseSetFact[]): ExerciseSetFact[] {
  const best = new Map<string, ExerciseSetFact>();
  for (const s of [...sets].sort(byTime)) {
    if (scoreOf(s) === null) continue;
    const key = groupKey(s);
    const current = best.get(key);
    if (!current || better(s, current)) best.set(key, s);
  }
  return [...best.values()];
}

export type SetRow = { text: string; count: number; isTop: boolean; isBest: boolean };

export type ExerciseEntry = {
  sessionId: string;
  sessionExerciseId: string;
  trainingDate: string;
  rows: SetRow[];
};

export type Trend = { from: string; to: string; sessions: number; direction: 'up' | 'down' | 'flat' };

export type ExerciseSummary = {
  id: string;
  name: string;
  lastDate: string;
  sessions: number;
  bests: ExerciseSetFact[];
  // Newest first.
  entries: ExerciseEntry[];
  trend: Trend | null;
};

function foldRows(sets: ExerciseSetFact[], bestIds: Set<string>): SetRow[] {
  const rows: SetRow[] = [];
  for (const s of [...sets].sort((a, b) => a.position - b.position)) {
    const text = formatSet(s);
    const isBest = bestIds.has(s.setId);
    const last = rows[rows.length - 1];
    // Identical neighbouring sets read as one row, "3 ×". A top or best set stays on
    // its own row.
    if (last && last.text === text && !s.isTop && !last.isTop && !isBest && !last.isBest) {
      last.count += 1;
    } else {
      rows.push({ text, count: 1, isTop: s.isTop, isBest });
    }
  }
  return rows;
}

const TREND_SESSIONS = 6;

// How the best set of each recent session moved, within the one group the latest session
// used (so kg and lb never meet). Needs three sessions.
function trendOf(sessionsOldestFirst: ExerciseSetFact[][]): Trend | null {
  if (sessionsOldestFirst.length === 0) return null;
  const latest = sessionsOldestFirst[sessionsOldestFirst.length - 1];
  const scored = latest.filter((s) => scoreOf(s) !== null);
  if (scored.length === 0) return null;
  const key = groupKey(scored[0]);
  const series: ExerciseSetFact[] = [];
  for (const sets of sessionsOldestFirst.slice(-TREND_SESSIONS)) {
    const inGroup = sets.filter((s) => groupKey(s) === key && scoreOf(s) !== null);
    if (inGroup.length === 0) continue;
    series.push(inGroup.reduce((a, b) => (better(b, a) ? b : a)));
  }
  if (series.length < 3) return null;
  const first = series[0];
  const last = series[series.length - 1];
  const a = scoreOf(first) ?? 0;
  const b = scoreOf(last) ?? 0;
  return {
    from: formatSet(first),
    to: formatSet(last),
    sessions: series.length,
    direction: b > a ? 'up' : b < a ? 'down' : 'flat',
  };
}

export function trendText(t: Trend): string {
  if (t.direction === 'flat') return `Best set steady at ${t.to} over the last ${t.sessions} sessions.`;
  return `Best set ${t.direction === 'up' ? 'up' : 'down'} from ${t.from} to ${t.to} over the last ${t.sessions} sessions.`;
}

// One summary per exercise, most recently trained first (ties by name).
export function summarizeExercises(facts: ExerciseSetFact[]): ExerciseSummary[] {
  const byExercise = new Map<string, ExerciseSetFact[]>();
  for (const f of facts) byExercise.set(f.exerciseId, [...(byExercise.get(f.exerciseId) ?? []), f]);

  const out: ExerciseSummary[] = [];
  for (const [id, sets] of byExercise) {
    const bests = personalBests(sets);
    const bestIds = new Set(bests.map((b) => b.setId));

    const bySession = new Map<string, ExerciseSetFact[]>();
    for (const s of sets) {
      bySession.set(s.sessionExerciseId, [...(bySession.get(s.sessionExerciseId) ?? []), s]);
    }
    const groups = [...bySession.values()].sort(
      (a, b) =>
        a[0].trainingDate.localeCompare(b[0].trainingDate) ||
        a[0].sessionExerciseId.localeCompare(b[0].sessionExerciseId),
    );

    const entries = groups
      .map((g) => ({
        sessionId: g[0].sessionId,
        sessionExerciseId: g[0].sessionExerciseId,
        trainingDate: g[0].trainingDate,
        rows: foldRows(g, bestIds),
      }))
      .reverse();

    out.push({
      id,
      name: sets[0].exerciseName,
      lastDate: entries[0].trainingDate,
      sessions: new Set(sets.map((s) => s.sessionId)).size,
      bests,
      entries,
      trend: trendOf(groups),
    });
  }
  return out.sort((a, b) => b.lastDate.localeCompare(a.lastDate) || a.name.localeCompare(b.name));
}

// The history of one exercise, for the detail screen.
export function summarizeOne(facts: ExerciseSetFact[], exerciseId: string): ExerciseSummary | null {
  return summarizeExercises(facts.filter((f) => f.exerciseId === exerciseId))[0] ?? null;
}
