import type { PlanBlockType, PlanItemType, SetKind, WeightUnit } from '@/db/schema';

// What an exercise item aims for. All optional: a plan never has to be exact.
// `amount` means what the exercise's kind means: kg for weight and load, seconds for
// time, metres for distance.
export type PlanTarget = {
  kind?: SetKind;
  sets?: number;
  reps?: number;
  amount?: number;
  // The weight unit for kg-type amounts. Missing means kg.
  unit?: WeightUnit;
};

export type PlanItemData = {
  id: string;
  position: number;
  itemType: PlanItemType;
  text: string;
  exerciseId: string | null;
  target: PlanTarget | null;
  // Epoch milliseconds, null while not ticked.
  checkedAt: number | null;
};

export type PlanBlockData = {
  id: string;
  position: number;
  type: PlanBlockType;
  title: string;
  items: PlanItemData[];
};

export type PlanData = {
  id: string;
  title: string;
  plannedDate: string;
  categoryId: string | null;
  durationMinutes: number | null;
  doneAt: number | null;
  loggedSessionId: string | null;
  blocks: PlanBlockData[];
};

export const BLOCK_LABELS: Record<PlanBlockType, string> = {
  warmup: 'Warm-up',
  strength: 'Strength',
  technique: 'Technique',
  drill: 'Drill',
  conditioning: 'Conditioning',
  mobility: 'Mobility',
  rehab: 'Rehab',
  sparring: 'Sparring',
  cooldown: 'Cool-down',
  note: 'Note',
};

// The kind of line a new item gets in a block of this type.
export function defaultItemType(block: PlanBlockType): PlanItemType {
  switch (block) {
    case 'technique':
      return 'technique';
    case 'drill':
    case 'sparring':
    case 'conditioning':
      return 'drill';
    case 'note':
      return 'note';
    default:
      return 'exercise';
  }
}

export function itemCounts(blocks: PlanBlockData[]): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const block of blocks) {
    for (const item of block.items) {
      total += 1;
      if (item.checkedAt !== null) done += 1;
    }
  }
  return { done, total };
}

export function parseTarget(json: string | null): PlanTarget | null {
  if (!json) return null;
  try {
    const raw = JSON.parse(json) as PlanTarget;
    return raw && typeof raw === 'object' ? raw : null;
  } catch {
    return null;
  }
}

// "3 × 8 × 60 kg", "3 sets", "8 reps". Empty when there is no target.
export function formatTarget(target: PlanTarget | null): string {
  if (!target) return '';
  const { sets, reps, amount, kind } = target;
  const unit = kind === 'time' ? 'sec' : kind === 'distance' ? 'm' : kind === 'bodyweight' ? '' : (target.unit ?? 'kg');
  const load = amount !== undefined ? `${kind === 'added_load' ? '+' : ''}${amount}${unit ? ` ${unit}` : ''}` : '';
  const parts = [sets !== undefined ? String(sets) : '', reps !== undefined ? String(reps) : '', load].filter(
    (p) => p !== '',
  );
  if (parts.length === 0) return '';
  if (parts.length === 1) {
    if (sets !== undefined) return `${sets} ${sets === 1 ? 'set' : 'sets'}`;
    if (reps !== undefined) return `${reps} reps`;
  }
  return parts.join(' × ');
}
