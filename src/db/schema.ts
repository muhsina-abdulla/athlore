import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

// Local SQLite schema. It mirrors the Supabase schema (docs/architecture.md).
// - ids are client-generated UUIDs, so a retried push can never duplicate a row
// - deletes are soft (deletedAt) so they can sync
// - timestamps are epoch milliseconds
// - user_id is not stored locally: the server sets it from the signed-in user

const timestamps = {
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
};

export const categories = sqliteTable(
  'categories',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex('categories_name_unique').on(sql`lower(${t.name})`)],
);

// The athlete's session types: the shared defaults plus their own. (The table is
// named user_session_types; the TypeScript name stays short.)
export const sessionTypes = sqliteTable(
  'user_session_types',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex('user_session_types_name_unique').on(sql`lower(${t.name})`)],
);

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    // 'YYYY-MM-DD' in the athlete's local calendar. All history, sorting and
    // analytics use this, never createdAt or submittedAt.
    trainingDate: text('training_date').notNull(),
    // Required for app sessions. Null only for migrated legacy rows.
    categoryId: text('category_id').references(() => categories.id),
    trainingFocus: text('training_focus'),
    durationMinutes: integer('duration_minutes'),
    // Legacy duration text, kept verbatim next to the parsed value.
    durationRaw: text('duration_raw'),
    techniques: text('techniques'),
    selfAssessment: text('self_assessment'),
    coachFeedback: text('coach_feedback'),
    // Who gave the feedback. Free text, so several coaches can be named.
    coachName: text('coach_name'),
    injuryNotes: text('injury_notes'),
    proudOf: text('proud_of'),
    toImprove: text('to_improve'),
    // Stored 1-10. The app shows it as 5 stars, and each point is half a star
    // (7 = three and a half stars). Legacy values keep their original numbers.
    rating: integer('rating'),
    // 1-5: Rough, Low, Okay, Good, Great (emotional mood). Legacy mood text goes in moodText.
    moodScale: integer('mood_scale'),
    moodText: text('mood_text'),
    source: text('source', { enum: ['app', 'legacy'] }).notNull().default('app'),
    // Set only when the server confirms the session. Null means not yet submitted.
    submittedAt: integer('submitted_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (t) => [
    index('sessions_training_date_idx').on(t.trainingDate),
    check('sessions_category_required', sql`${t.source} = 'legacy' OR ${t.categoryId} IS NOT NULL`),
    check('sessions_rating_range', sql`${t.rating} IS NULL OR (${t.rating} BETWEEN 1 AND 10)`),
    check('sessions_mood_range', sql`${t.moodScale} IS NULL OR (${t.moodScale} BETWEEN 1 AND 5)`),
  ],
);

// Which session types a session has (a session can have several).
export const sessionTypeAssignments = sqliteTable(
  'session_type_assignments',
  {
    sessionId: text('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    sessionTypeId: text('session_type_id')
      .notNull()
      .references(() => sessionTypes.id),
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.sessionTypeId] })],
);

export const WEIGHT_UNITS = ['kg', 'lb'] as const;
export type WeightUnit = (typeof WEIGHT_UNITS)[number];

export const SET_KINDS = ['reps_weight', 'added_load', 'bodyweight', 'time', 'distance'] as const;
export type SetKind = (typeof SET_KINDS)[number];

export const exercises = sqliteTable(
  'exercises',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    // Master-list exercises come from the app (isCustom = false); the athlete's
    // own additions are custom.
    isCustom: integer('is_custom', { mode: 'boolean' }).notNull().default(false),
    muscleGroup: text('muscle_group'),
    // How its sets are logged unless changed: weight, added load, bodyweight,
    // time or distance.
    defaultKind: text('default_kind', { enum: SET_KINDS }).notNull().default('reps_weight'),
    ...timestamps,
  },
  (t) => [uniqueIndex('exercises_name_unique').on(sql`lower(${t.name})`)],
);

export const sessionExercises = sqliteTable(
  'session_exercises',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id),
    position: integer('position').notNull(),
    notes: text('notes'),
    ...timestamps,
  },
  (t) => [index('session_exercises_session_idx').on(t.sessionId)],
);

export const exerciseSets = sqliteTable(
  'exercise_sets',
  {
    id: text('id').primaryKey(),
    sessionExerciseId: text('session_exercise_id')
      .notNull()
      .references(() => sessionExercises.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    kind: text('kind', { enum: SET_KINDS }).notNull(),
    isTop: integer('is_top', { mode: 'boolean' }).notNull().default(false),
    reps: integer('reps'),
    weight: real('weight'),
    weightUnit: text('weight_unit', { enum: WEIGHT_UNITS }),
    addedLoad: real('added_load'),
    durationSeconds: integer('duration_seconds'),
    distanceMeters: real('distance_m'),
    ...timestamps,
  },
  (t) => [index('exercise_sets_session_exercise_idx').on(t.sessionExerciseId)],
);

// ---------- Goals and milestones ----------
// Synced as one unit per goal (the goal, its milestones and their links) through the
// outbox entity 'goal' and the server's push_goal function (see docs/architecture.md).

export const goals = sqliteTable('goals', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  position: integer('position').notNull(),
  archivedAt: integer('archived_at', { mode: 'timestamp_ms' }),
  ...timestamps,
});

export const MILESTONE_KINDS = ['measurable', 'skill'] as const;
export type MilestoneKind = (typeof MILESTONE_KINDS)[number];

// A step on a goal's path. A measurable milestone completes by itself when its criteria
// are met; a skill milestone is ticked off by hand.
export const milestones = sqliteTable(
  'milestones',
  {
    id: text('id').primaryKey(),
    goalId: text('goal_id')
      .notNull()
      .references(() => goals.id),
    position: integer('position').notNull(),
    title: text('title').notNull(),
    kind: text('kind', { enum: MILESTONE_KINDS }).notNull(),
    // JSON, measurable milestones only (see features/goals/criteria.ts).
    criteria: text('criteria'),
    completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
    completedBy: text('completed_by', { enum: ['auto', 'manual'] }),
    ...timestamps,
  },
  (t) => [index('milestones_goal_idx').on(t.goalId)],
);

// Sessions a milestone is linked to (optional).
export const milestoneSessions = sqliteTable(
  'milestone_sessions',
  {
    milestoneId: text('milestone_id')
      .notNull()
      .references(() => milestones.id, { onDelete: 'cascade' }),
    sessionId: text('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.milestoneId, t.sessionId] })],
);

// ---------- Local only (never synced) ----------

// One autosaved form per session being written or edited. The id is the
// session's own id, so a draft turns into its session without re-keying.
export const drafts = sqliteTable('drafts', {
  sessionId: text('session_id').primaryKey(),
  // true when the draft edits a session that already exists.
  isEdit: integer('is_edit', { mode: 'boolean' }).notNull().default(false),
  payload: text('payload').notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});

// Work waiting to reach the server. One row per entity; saving again replaces it.
export const outbox = sqliteTable(
  'outbox',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    entity: text('entity', { enum: ['category', 'session_type', 'exercise', 'session', 'goal', 'limitation', 'coach'] }).notNull(),
    entityId: text('entity_id').notNull(),
    status: text('status', { enum: ['pending', 'in_flight', 'failed'] })
      .notNull()
      .default('pending'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [uniqueIndex('outbox_entity_unique').on(t.entity, t.entityId)],
);

export const syncMeta = sqliteTable('sync_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

// ---------- Body ----------
// Not synced yet (see docs/roadmap.md).

// An injury or limitation the athlete is working around, such as "left shoulder: avoid
// overhead pressing". Plans read the active ones. Ending one keeps it, with an end date.
export const limitations = sqliteTable('limitations', {
  id: text('id').primaryKey(),
  area: text('area').notNull(),
  // JSON array of muscle groups to spare, from the exercise list's groups (MUSCLE_GROUPS).
  muscleGroups: text('muscle_groups'),
  avoid: text('avoid'),
  note: text('note'),
  since: text('since').notNull(), // YYYY-MM-DD
  endedOn: text('ended_on'), // YYYY-MM-DD, set when it no longer applies
  ...timestamps,
});

// ---------- Coaches ----------
// Synced like the lookup tables (outbox entity 'coach').

// Coaches to pick from when recording feedback. A session still stores the chosen names
// as text (sessions.coachName, comma separated), so nothing here changes a saved session.
export const coaches = sqliteTable(
  'coaches',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex('coaches_name_idx').on(sql`lower(${t.name})`)],
);

// ---------- Plans ----------
// Not synced yet: they live on this phone until their Supabase tables and outbox
// entries are built (see docs/roadmap.md). Blocks and items are removed for real
// (nothing syncs them yet); only a plan is soft-deleted.

export const PLAN_BLOCK_TYPES = [
  'warmup',
  'strength',
  'technique',
  'drill',
  'conditioning',
  'mobility',
  'rehab',
  'sparring',
  'cooldown',
  'note',
] as const;
export type PlanBlockType = (typeof PLAN_BLOCK_TYPES)[number];

export const PLAN_ITEM_TYPES = ['exercise', 'technique', 'drill', 'note'] as const;
export type PlanItemType = (typeof PLAN_ITEM_TYPES)[number];

// One planned session on one day. It becomes a log entry through "Finish training".
export const plans = sqliteTable(
  'plans',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    // 'YYYY-MM-DD', the day the athlete plans to train.
    plannedDate: text('planned_date').notNull(),
    categoryId: text('category_id').references(() => categories.id),
    durationMinutes: integer('duration_minutes'),
    source: text('source', { enum: ['manual'] })
      .notNull()
      .default('manual'),
    // Set once the logged session is saved.
    doneAt: integer('done_at', { mode: 'timestamp_ms' }),
    // The session (or its draft) made from this plan.
    loggedSessionId: text('logged_session_id'),
    ...timestamps,
  },
  (t) => [index('plans_date_idx').on(t.plannedDate)],
);

// A typed section of a plan: warm-up, strength, technique, rehab...
export const planBlocks = sqliteTable(
  'plan_blocks',
  {
    id: text('id').primaryKey(),
    planId: text('plan_id')
      .notNull()
      .references(() => plans.id),
    position: integer('position').notNull(),
    type: text('type', { enum: PLAN_BLOCK_TYPES }).notNull(),
    title: text('title').notNull(),
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  },
  (t) => [index('plan_blocks_plan_idx').on(t.planId)],
);

// One tick-able line in a block.
export const planItems = sqliteTable(
  'plan_items',
  {
    id: text('id').primaryKey(),
    blockId: text('block_id')
      .notNull()
      .references(() => planBlocks.id),
    position: integer('position').notNull(),
    itemType: text('item_type', { enum: PLAN_ITEM_TYPES }).notNull(),
    text: text('text').notNull(),
    exerciseId: text('exercise_id').references(() => exercises.id),
    // JSON (see features/plans/target.ts): sets, reps and load, or time, distance.
    target: text('target'),
    checkedAt: integer('checked_at', { mode: 'timestamp_ms' }),
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  },
  (t) => [index('plan_items_block_idx').on(t.blockId)],
);

// ---------- Ask ----------
// The chat history on this phone. Local only, never synced: it is a convenience, and the
// answers can be asked again from the records.
export const askMessages = sqliteTable(
  'ask_messages',
  {
    id: text('id').primaryKey(),
    role: text('role', { enum: ['user', 'assistant'] }).notNull(),
    // The question as typed (user), or a short plain-text version of the answer (assistant).
    text: text('text').notNull(),
    // JSON array of labelled answer blocks (assistant only), see features/ask/answer.ts.
    blocks: text('blocks'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [index('ask_messages_created_idx').on(t.createdAt)],
);
