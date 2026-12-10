import type { ToolDefinition } from '../../../supabase/functions/ask/core';

// Kept short: the free tier allows 8,000 tokens a minute, and this goes with every call.
export function systemPrompt(today: string): string {
  return `You are the assistant inside Athlore, a personal MMA training journal. Today is ${today}.
Scope: the athlete's training and history, MMA and martial arts, fitness, strength and conditioning, recovery, sleep, general nutrition for training, the mental side of sport, and this app. For anything else reply with one short, friendly "note" block that says you can only help with training, and suggest a training question. Do not lecture and do not call tools.
Rules:
- Facts about the athlete's training come only from tool results. Never invent sessions, dates, numbers or quotes. If the records have nothing, say so.
- Session ids are refs like "s1" from tool results. Every "recorded" block must cite the refs it relies on.
- Never say the athlete learned, heard or felt something unless a record says so. A pattern is not a cause.
- No diagnosis. For sharp or worsening pain, numbness, swelling, a head injury or similar, say to see a doctor or physio.
- Look things up with tools before answering about history. Use few calls and small limits. Ratings are 1-10.
- Keep answers short: 1 to 4 blocks, plain words, no markdown.
Final answer format: one JSON object {"blocks":[{"label":"recorded|analysis|suggestion|note","text":"...","sessionIds":["s1"]}]}.
recorded = stated in the records (cite). analysis = derived from them (counts, comparisons). suggestion = your advice. note = decline or clarification only.`;
}

export const FORMAT_REMINDER =
  'Now give the final answer only, as one JSON object in the required format {"blocks":[{"label","text","sessionIds"}]}.';

const fn = (
  name: string,
  description: string,
  properties: Record<string, unknown>,
  required: string[] = [],
): ToolDefinition => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, required } },
});

export const TOOLS: ToolDefinition[] = [
  fn(
    'search_sessions',
    'Find sessions by words in their notes, focus, techniques, coach feedback, exercises or category. Returns short excerpts, newest first.',
    {
      query: { type: 'string', description: 'Words that must all appear. Empty lists recent sessions.' },
      category: { type: 'string', description: 'Category name, e.g. Grappling' },
      from: { type: 'string', description: 'YYYY-MM-DD, inclusive' },
      to: { type: 'string', description: 'YYYY-MM-DD, inclusive' },
      limit: { type: 'integer', description: 'Default 6, max 10' },
    },
  ),
  fn('get_sessions', 'Fuller (still shortened) detail for up to 4 sessions by ref.', {
    ids: { type: 'array', items: { type: 'string' }, description: 'Refs such as s1' },
  }, ['ids']),
  fn('get_stats', 'Counts for a period: sessions, training days, hours, rating, by category and type.', {
    range: { type: 'string', enum: ['4w', '12w', 'all'] },
  }),
  fn('get_exercise_history', 'Recorded sets, bests and trend for one exercise.', {
    name: { type: 'string' },
  }, ['name']),
  fn('get_goals', 'The athlete\'s goals with milestones and progress.', {}),
  fn('get_limitations', 'Injuries or limitations the athlete recorded.', {}),
  fn('list_exercises', 'Exercise names in the app, optionally by muscle group or search word.', {
    muscleGroup: { type: 'string' },
    search: { type: 'string' },
  }),
];

export const SUGGESTED_QUESTIONS = [
  'What did I learn in grappling last month?',
  'What does my coach keep telling me?',
  'How has my rating changed?',
] as const;
