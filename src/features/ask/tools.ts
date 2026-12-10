// The tools the model can ask for. The MODEL requests them; the APP runs them here, on
// the phone's own database, so unsynced sessions and local goals are included. Results are
// compact (about 1.5k tokens at most): excerpts, never whole sessions.
//
// Sessions are shown to the model as short refs ("s1", "s2") instead of UUIDs: cheaper,
// and the model cannot mistype them. `Refs` maps them back.
import { and, asc, desc, eq, inArray, isNull, like } from 'drizzle-orm';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

import * as schema from '@/db/schema';
import {
  categories,
  exerciseSets,
  exercises,
  goals,
  limitations,
  milestones,
  sessionExercises,
  sessions,
  sessionTypeAssignments,
  sessionTypes,
} from '@/db/schema';
import {
  formatSet,
  summarizeOne,
  trendText,
  type ExerciseSetFact,
} from '@/features/analytics/exerciseHistory';
import { computeStats, type RangeKey, type StatFact } from '@/features/analytics/stats';
import {
  describeCriteria,
  describeProgress,
  parseCriteria,
  progressOf,
} from '@/features/goals/criteria';
import { buildHistoryWhere } from '@/features/sessions/historyFilter';

// Any Drizzle SQLite database with this schema: the phone's (expo-sqlite) or a test one.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AskDb = BaseSQLiteDatabase<'sync', any, typeof schema>;

export class Refs {
  private byId = new Map<string, string>();
  private byRef = new Map<string, string>();

  ref(id: string): string {
    let r = this.byId.get(id);
    if (!r) {
      r = `s${this.byId.size + 1}`;
      this.byId.set(id, r);
      this.byRef.set(r, id);
    }
    return r;
  }

  // A ref the model wrote, or null when no tool ever showed it.
  resolve(ref: string): string | null {
    return this.byRef.get(ref.trim().toLowerCase()) ?? null;
  }
}

export type ToolContext = { db: AskDb; today: string; refs: Refs };

// ~1.5k tokens of JSON.
const MAX_CHARS = 5500;

const clip = (text: string | null, max: number): string | undefined => {
  if (!text) return undefined;
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

// A window of text around the first search word, so a hit deep in a long note shows.
function excerpt(text: string | null, words: string[], max: number): string | undefined {
  if (!text) return undefined;
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const lower = t.toLowerCase();
  const at = words.map((w) => lower.indexOf(w.toLowerCase())).find((i) => i >= 0);
  if (at === undefined) return clip(t, max);
  const start = Math.max(0, at - Math.floor(max / 3));
  const piece = t.slice(start, start + max);
  return `${start > 0 ? '…' : ''}${piece}${start + max < t.length ? '…' : ''}`;
}

// Serialises `{...meta, items}`, dropping items from the end until it fits.
function pack(meta: Record<string, unknown>, items: unknown[]): string {
  let n = items.length;
  for (;;) {
    const out = JSON.stringify({ ...meta, items: items.slice(0, n), ...(n < items.length ? { truncated: true } : {}) });
    if (out.length <= MAX_CHARS || n === 0) return out;
    n -= 1;
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const asDate = (v: unknown): string | null => (typeof v === 'string' && DATE.test(v) ? v : null);
const asString = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const asLimit = (v: unknown, def: number, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(Math.floor(v), 1), max) : def;

// ---------- the tools ----------

function searchSessions(args: Record<string, unknown>, ctx: ToolContext): string {
  const query = asString(args.query);
  const words = query.split(/\s+/).filter(Boolean);
  const categoryName = asString(args.category);
  let categoryIds: string[] = [];
  if (categoryName) {
    categoryIds = ctx.db
      .select({ id: categories.id })
      .from(categories)
      .where(like(categories.name, `%${categoryName.replace(/[\\%_]/g, '')}%`))
      .all()
      .map((c) => c.id);
    if (categoryIds.length === 0) return pack({ note: `No category matches "${categoryName}".` }, []);
  }
  const rows = ctx.db
    .select({
      id: sessions.id,
      date: sessions.trainingDate,
      category: categories.name,
      focus: sessions.trainingFocus,
      rating: sessions.rating,
      techniques: sessions.techniques,
      coachFeedback: sessions.coachFeedback,
      coachName: sessions.coachName,
      toImprove: sessions.toImprove,
      selfAssessment: sessions.selfAssessment,
      injury: sessions.injuryNotes,
      proudOf: sessions.proudOf,
    })
    .from(sessions)
    .leftJoin(categories, eq(categories.id, sessions.categoryId))
    .where(
      buildHistoryWhere({ query, categoryIds, from: asDate(args.from), to: asDate(args.to) }),
    )
    .orderBy(desc(sessions.trainingDate), desc(sessions.createdAt))
    .limit(asLimit(args.limit, 6, 10))
    .all();

  const items = rows.map((r) => ({
    id: ctx.refs.ref(r.id),
    date: r.date,
    category: r.category ?? undefined,
    focus: clip(r.focus, 80),
    rating: r.rating ?? undefined,
    coach: clip(r.coachName, 40),
    // Long notes show a window around the match; the rest stay short.
    techniques: excerpt(r.techniques, words, 160),
    coachFeedback: excerpt(r.coachFeedback, words, 160),
    toImprove: excerpt(r.toImprove, words, 120),
    selfAssessment: words.length > 0 ? excerpt(r.selfAssessment, words, 120) : undefined,
    injury: words.length > 0 ? excerpt(r.injury, words, 80) : undefined,
    proudOf: words.length > 0 ? excerpt(r.proudOf, words, 80) : undefined,
  }));
  return pack({ note: 'Rating is 1-10. Newest first.', found: items.length }, items);
}

function getSessions(args: Record<string, unknown>, ctx: ToolContext): string {
  const refs = Array.isArray(args.ids) ? args.ids.filter((x): x is string => typeof x === 'string') : [];
  const ids = refs.map((r) => ctx.refs.resolve(r)).filter((x): x is string => x !== null).slice(0, 4);
  if (ids.length === 0) return pack({ note: 'No known session ids. Use search_sessions first.' }, []);

  const rows = ctx.db
    .select({ s: sessions, category: categories.name })
    .from(sessions)
    .leftJoin(categories, eq(categories.id, sessions.categoryId))
    .where(and(inArray(sessions.id, ids), isNull(sessions.deletedAt)))
    .all();
  const types = ctx.db
    .select({ sessionId: sessionTypeAssignments.sessionId, name: sessionTypes.name })
    .from(sessionTypeAssignments)
    .innerJoin(sessionTypes, eq(sessionTypes.id, sessionTypeAssignments.sessionTypeId))
    .where(inArray(sessionTypeAssignments.sessionId, ids))
    .all();
  const sets = ctx.db
    .select({
      sessionId: sessionExercises.sessionId,
      exercise: exercises.name,
      position: sessionExercises.position,
      set: exerciseSets,
    })
    .from(exerciseSets)
    .innerJoin(sessionExercises, eq(sessionExercises.id, exerciseSets.sessionExerciseId))
    .innerJoin(exercises, eq(exercises.id, sessionExercises.exerciseId))
    .where(
      and(
        inArray(sessionExercises.sessionId, ids),
        isNull(sessionExercises.deletedAt),
        isNull(exerciseSets.deletedAt),
      ),
    )
    .orderBy(asc(sessionExercises.position), asc(exerciseSets.position))
    .all();

  const items = rows.map(({ s, category }) => {
    const byExercise = new Map<string, string[]>();
    for (const x of sets.filter((e) => e.sessionId === s.id)) {
      const fact: ExerciseSetFact = {
        exerciseId: '',
        exerciseName: x.exercise,
        sessionId: s.id,
        sessionExerciseId: '',
        trainingDate: s.trainingDate,
        setId: x.set.id,
        position: x.set.position,
        kind: x.set.kind,
        isTop: x.set.isTop,
        reps: x.set.reps,
        weight: x.set.weight,
        weightUnit: x.set.weightUnit,
        addedLoad: x.set.addedLoad,
        durationSeconds: x.set.durationSeconds,
        distanceMeters: x.set.distanceMeters,
      };
      byExercise.set(x.exercise, [...(byExercise.get(x.exercise) ?? []), formatSet(fact)]);
    }
    return {
      id: ctx.refs.ref(s.id),
      date: s.trainingDate,
      category: category ?? undefined,
      types: types.filter((t) => t.sessionId === s.id).map((t) => t.name),
      focus: clip(s.trainingFocus, 100),
      minutes: s.durationMinutes ?? undefined,
      rating: s.rating ?? undefined,
      moodScale: s.moodScale ?? undefined,
      mood: clip(s.moodText, 60),
      coach: clip(s.coachName, 40),
      techniques: clip(s.techniques, 300),
      selfAssessment: clip(s.selfAssessment, 300),
      coachFeedback: clip(s.coachFeedback, 300),
      injury: clip(s.injuryNotes, 200),
      proudOf: clip(s.proudOf, 150),
      toImprove: clip(s.toImprove, 200),
      exercises: [...byExercise].slice(0, 8).map(([name, list]) => `${name}: ${list.slice(0, 6).join(', ')}`),
    };
  });
  return pack({ note: 'Rating is 1-10. Texts are shortened.' }, items);
}

function statFacts(db: AskDb): StatFact[] {
  const rows = db
    .select({
      id: sessions.id,
      trainingDate: sessions.trainingDate,
      categoryName: categories.name,
      durationMinutes: sessions.durationMinutes,
      rating: sessions.rating,
    })
    .from(sessions)
    .leftJoin(categories, eq(categories.id, sessions.categoryId))
    .where(isNull(sessions.deletedAt))
    .orderBy(asc(sessions.trainingDate))
    .all();
  const assigned = db
    .select({ sessionId: sessionTypeAssignments.sessionId, name: sessionTypes.name })
    .from(sessionTypeAssignments)
    .innerJoin(sessionTypes, eq(sessionTypes.id, sessionTypeAssignments.sessionTypeId))
    .all();
  const byId = new Map<string, string[]>();
  for (const a of assigned) byId.set(a.sessionId, [...(byId.get(a.sessionId) ?? []), a.name]);
  return rows.map((r) => ({ ...r, typeNames: byId.get(r.id) ?? [] }));
}

function getStats(args: Record<string, unknown>, ctx: ToolContext): string {
  const range: RangeKey = args.range === '12w' || args.range === 'all' ? args.range : '4w';
  const s = computeStats(statFacts(ctx.db), range, ctx.today);
  const share = (x: { name: string; sessions: number; minutes: number }) => ({
    name: x.name,
    sessions: x.sessions,
    hours: Math.round((x.minutes / 60) * 10) / 10,
  });
  return JSON.stringify({
    range,
    note: 'Sessions and training days are different counts. Rating is 1-10.',
    sessions: s.sessions,
    trainingDays: s.trainingDays,
    hours: Math.round((s.totalMinutes / 60) * 10) / 10,
    sessionsWithDuration: s.withDuration,
    averageRating: s.averageRating,
    ratedSessions: s.rated,
    daysPerWeek: s.daysPerWeek,
    activeWeeks: s.activeWeeks,
    streakWeeks: s.streakWeeks,
    byCategory: s.byCategory.slice(0, 6).map(share),
    byType: s.byType.slice(0, 6).map(share),
    ratingByMonth: s.ratingByMonth,
  });
}

function getExerciseHistory(args: Record<string, unknown>, ctx: ToolContext): string {
  const name = asString(args.name);
  if (!name) return JSON.stringify({ error: 'name is required' });
  const matches = ctx.db
    .select({ id: exercises.id, name: exercises.name })
    .from(exercises)
    .where(and(isNull(exercises.deletedAt), like(exercises.name, `%${name.replace(/[\\%_]/g, '')}%`)))
    .all();
  if (matches.length === 0) return JSON.stringify({ note: `No exercise matches "${name}".` });
  const exact = matches.find((m) => m.name.toLowerCase() === name.toLowerCase());
  const pick = exact ?? matches[0];

  const facts: ExerciseSetFact[] = ctx.db
    .select({
      exerciseId: exercises.id,
      exerciseName: exercises.name,
      sessionId: sessions.id,
      sessionExerciseId: sessionExercises.id,
      trainingDate: sessions.trainingDate,
      setId: exerciseSets.id,
      position: exerciseSets.position,
      kind: exerciseSets.kind,
      isTop: exerciseSets.isTop,
      reps: exerciseSets.reps,
      weight: exerciseSets.weight,
      weightUnit: exerciseSets.weightUnit,
      addedLoad: exerciseSets.addedLoad,
      durationSeconds: exerciseSets.durationSeconds,
      distanceMeters: exerciseSets.distanceMeters,
    })
    .from(exerciseSets)
    .innerJoin(sessionExercises, eq(sessionExercises.id, exerciseSets.sessionExerciseId))
    .innerJoin(exercises, eq(exercises.id, sessionExercises.exerciseId))
    .innerJoin(sessions, eq(sessions.id, sessionExercises.sessionId))
    .where(
      and(
        eq(exercises.id, pick.id),
        isNull(sessions.deletedAt),
        isNull(sessionExercises.deletedAt),
        isNull(exerciseSets.deletedAt),
      ),
    )
    .all();
  const summary = summarizeOne(facts, pick.id);
  if (!summary) return JSON.stringify({ exercise: pick.name, note: 'No sets recorded for it yet.' });
  return pack(
    {
      exercise: summary.name,
      sessions: summary.sessions,
      others: matches.length > 1 ? matches.filter((m) => m.id !== pick.id).slice(0, 4).map((m) => m.name) : undefined,
      bests: summary.bests.map((b) => ({ set: formatSet(b), date: b.trainingDate, session: ctx.refs.ref(b.sessionId) })),
      trend: summary.trend ? trendText(summary.trend) : undefined,
    },
    summary.entries.slice(0, 6).map((e) => ({
      date: e.trainingDate,
      session: ctx.refs.ref(e.sessionId),
      sets: e.rows.map((r) => (r.count > 1 ? `${r.count} x ${r.text}` : r.text)).join(', '),
    })),
  );
}

function getGoals(_args: Record<string, unknown>, ctx: ToolContext): string {
  const goalRows = ctx.db
    .select()
    .from(goals)
    .where(and(isNull(goals.deletedAt), isNull(goals.archivedAt)))
    .orderBy(asc(goals.position))
    .all();
  const mileRows = ctx.db
    .select()
    .from(milestones)
    .where(isNull(milestones.deletedAt))
    .orderBy(asc(milestones.position))
    .all();
  const cats = new Map(ctx.db.select().from(categories).all().map((c) => [c.id, c.name]));
  const facts = ctx.db
    .select({
      id: sessions.id,
      trainingDate: sessions.trainingDate,
      categoryId: sessions.categoryId,
      durationMinutes: sessions.durationMinutes,
    })
    .from(sessions)
    .where(isNull(sessions.deletedAt))
    .all();

  return pack(
    { note: 'Goals and their milestone paths.' },
    goalRows.map((g) => ({
      goal: g.title,
      milestones: mileRows
        .filter((m) => m.goalId === g.id)
        .map((m) => {
          const c = m.kind === 'measurable' ? parseCriteria(m.criteria) : null;
          return {
            title: m.title,
            kind: m.kind,
            done: m.completedAt !== null,
            target: c ? describeCriteria(c, c.categoryId ? (cats.get(c.categoryId) ?? null) : null) : undefined,
            progress: c && !m.completedAt ? describeProgress(c, progressOf(c, facts)) : undefined,
          };
        }),
    })),
  );
}

function getLimitations(_args: Record<string, unknown>, ctx: ToolContext): string {
  const rows = ctx.db
    .select()
    .from(limitations)
    .where(isNull(limitations.deletedAt))
    .orderBy(desc(limitations.since))
    .all();
  const sorted = [...rows.filter((r) => !r.endedOn), ...rows.filter((r) => r.endedOn)];
  return pack(
    { note: 'Limitations the athlete recorded. Not a diagnosis.' },
    sorted.slice(0, 10).map((r) => ({
      area: r.area,
      active: !r.endedOn,
      since: r.since,
      endedOn: r.endedOn ?? undefined,
      avoid: clip(r.avoid, 120),
      note: clip(r.note, 160),
    })),
  );
}

function listExercises(args: Record<string, unknown>, ctx: ToolContext): string {
  const group = asString(args.muscleGroup).toLowerCase();
  const search = asString(args.search).toLowerCase();
  const rows = ctx.db
    .select({ name: exercises.name, group: exercises.muscleGroup })
    .from(exercises)
    .where(isNull(exercises.deletedAt))
    .orderBy(asc(exercises.name))
    .all()
    .filter(
      (r) =>
        (!group || (r.group ?? '').toLowerCase().includes(group)) &&
        (!search || r.name.toLowerCase().includes(search)),
    );
  const byGroup = new Map<string, string[]>();
  for (const r of rows) byGroup.set(r.group ?? 'Other', [...(byGroup.get(r.group ?? 'Other') ?? []), r.name]);
  return pack(
    { total: rows.length },
    [...byGroup].map(([g, names]) => ({ group: g, names: names.slice(0, 25) })),
  );
}

const RUNNERS: Record<string, (args: Record<string, unknown>, ctx: ToolContext) => string> = {
  search_sessions: searchSessions,
  get_sessions: getSessions,
  get_stats: getStats,
  get_exercise_history: getExerciseHistory,
  get_goals: getGoals,
  get_limitations: getLimitations,
  list_exercises: listExercises,
};

// Never throws: a bad call comes back as an error the model can read.
export function runTool(name: string, rawArgs: string, ctx: ToolContext): string {
  const run = RUNNERS[name];
  if (!run) return JSON.stringify({ error: `Unknown tool ${name}` });
  let args: Record<string, unknown> = {};
  try {
    const parsed: unknown = rawArgs.trim() ? JSON.parse(rawArgs) : {};
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      args = parsed as Record<string, unknown>;
    }
  } catch {
    return JSON.stringify({ error: 'Arguments were not valid JSON' });
  }
  try {
    return run(args, ctx);
  } catch {
    return JSON.stringify({ error: 'The lookup failed' });
  }
}
