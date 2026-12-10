import type { Db } from '@/db/client';
import { outbox } from '@/db/schema';
import { requestSync } from '@/sync/signal';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export type OutboxEntity = (typeof outbox.$inferInsert)['entity'];

// Queue an entity for the server. Saving the same entity again replaces its queue entry,
// so there is at most one per entity and retries stay idempotent.
export function enqueue(tx: Tx | Db, entity: OutboxEntity, entityId: string): void {
  tx.insert(outbox)
    .values({ entity, entityId, status: 'pending', attempts: 0, createdAt: new Date() })
    .onConflictDoUpdate({
      target: [outbox.entity, outbox.entityId],
      set: { status: 'pending', attempts: 0, lastError: null },
    })
    .run();
  // The worker waits a moment, so by the time it runs the transaction has committed.
  requestSync();
}
