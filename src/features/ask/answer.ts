// The model's final answer: a list of labelled blocks. Pure, so it can be tested.
//
// recorded   = said in the athlete's own history (must cite sessions)
// analysis   = derived from the history (counts, comparisons)
// suggestion = generated advice
// note       = a short decline or clarification that claims nothing about the records

export const MODEL_LABELS = ['recorded', 'analysis', 'suggestion', 'note'] as const;
export type BlockLabel = (typeof MODEL_LABELS)[number];

export type AnswerBlock = {
  label: BlockLabel;
  text: string;
  sessionIds: string[];
  // A recorded block that cites no session the app actually looked up. Shown quietly.
  uncited?: boolean;
};

const MAX_BLOCKS = 6;
const MAX_TEXT = 1200;

const isLabel = (v: unknown): v is BlockLabel =>
  typeof v === 'string' && (MODEL_LABELS as readonly string[]).includes(v);

// Turns an id the model wrote into a real session id, or null when it is not one the app
// looked up. Null here (not a function) keeps every id, for blocks read back from storage.
export type ResolveId = ((id: string) => string | null) | null;

function toBlock(raw: unknown, resolve: ResolveId): AnswerBlock | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as { label?: unknown; text?: unknown; sessionIds?: unknown };
  if (!isLabel(r.label) || typeof r.text !== 'string') return null;
  const text = r.text.trim().slice(0, MAX_TEXT);
  if (text === '') return null;
  // Only sessions the tools really returned can be cited: an invented id is dropped.
  const ids = Array.isArray(r.sessionIds)
    ? [
        ...new Set(
          r.sessionIds.flatMap((s) => {
            if (typeof s !== 'string') return [];
            const id = resolve ? resolve(s) : s;
            return id ? [id] : [];
          }),
        ),
      ]
    : [];
  const block: AnswerBlock = { label: r.label, text, sessionIds: ids };
  if (r.label === 'recorded' && ids.length === 0) block.uncited = true;
  return block;
}

// Models sometimes wrap JSON in a code fence or add a sentence around it.
function extractJson(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end <= start) return undefined;
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      return undefined;
    }
  }
}

// Strict: the blocks, or null when the reply is not a valid answer.
export function parseAnswer(raw: string | null, resolve: ResolveId): AnswerBlock[] | null {
  if (!raw) return null;
  const value = extractJson(raw);
  const list = Array.isArray(value)
    ? value
    : typeof value === 'object' && value !== null && Array.isArray((value as { blocks?: unknown }).blocks)
      ? (value as { blocks: unknown[] }).blocks
      : typeof value === 'object' && value !== null
        ? [value]
        : null;
  if (!list) return null;
  const blocks = list.slice(0, MAX_BLOCKS).map((b) => toBlock(b, resolve));
  // One bad block makes the whole reply untrustworthy.
  if (blocks.length === 0 || blocks.some((b) => b === null)) return null;
  return blocks as AnswerBlock[];
}

// What to show when the reply is not valid: the text, labelled as a suggestion because
// nothing in it was checked against the records. Null when there is nothing to show.
export function fallbackAnswer(raw: string | null): AnswerBlock[] | null {
  const text = (raw ?? '').trim();
  if (text === '' || text.startsWith('{') || text.startsWith('[')) return null;
  return [{ label: 'suggestion', text: text.slice(0, MAX_TEXT), sessionIds: [] }];
}

// A short plain-text version, kept in the chat history and sent as context later.
export function blocksToText(blocks: AnswerBlock[]): string {
  return blocks.map((b) => b.text).join('\n');
}

export function parseStoredBlocks(json: string | null): AnswerBlock[] {
  if (!json) return [];
  try {
    const value: unknown = JSON.parse(json);
    if (!Array.isArray(value)) return [];
    return value.flatMap((b) => {
      const block = toBlock(b, null);
      return block ? [block] : [];
    });
  } catch {
    return [];
  }
}
