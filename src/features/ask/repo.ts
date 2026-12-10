import { asc, isNotNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { db } from '@/db/client';
import { askMessages } from '@/db/schema';
import { newId } from '@/lib/id';

import { blocksToText, parseStoredBlocks, type AnswerBlock } from './answer';

export type ChatEntry = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  blocks: AnswerBlock[];
  createdAt: Date;
};

// The chat history on this phone, oldest first. Local only.
export function useChat(): ChatEntry[] {
  const { data } = useLiveQuery(db.select().from(askMessages).orderBy(asc(askMessages.createdAt)));
  return useMemo(
    () => data.map((r) => ({ id: r.id, role: r.role, text: r.text, blocks: parseStoredBlocks(r.blocks), createdAt: r.createdAt })),
    [data],
  );
}

export function saveUserMessage(text: string): void {
  db.insert(askMessages).values({ id: newId(), role: 'user', text, blocks: null, createdAt: new Date() }).run();
}

export function saveAnswer(blocks: AnswerBlock[]): void {
  db.insert(askMessages)
    .values({
      id: newId(),
      role: 'assistant',
      text: blocksToText(blocks),
      blocks: JSON.stringify(blocks),
      createdAt: new Date(),
    })
    .run();
}

export function clearChat(): void {
  // A WHERE clause on purpose: SQLite skips change notifications for a bare DELETE (the
  // truncate optimisation), so the live chat list would not refresh.
  db.delete(askMessages).where(isNotNull(askMessages.id)).run();
}
