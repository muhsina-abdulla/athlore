import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { Button, Card, StackScreen, Txt } from '@/components/ui';
import { useDeletedSessions } from '@/features/sessions/queries';
import { DELETED_RETENTION_DAYS, daysUntilPurge, emptyDeletedSessions } from '@/features/sessions/purge';
import { restoreSession } from '@/features/sessions/repo';
import { formatDay, toDateKey } from '@/lib/dates';
import { space } from '@/theme/tokens';

// A recycle bin. Deleted sessions are kept for DELETED_RETENTION_DAYS (see purge.ts), then
// removed for good. Restoring one before then brings it back exactly as it was, with its
// exercises, sets and notes.
function deletedOn(deletedAt: Date): string {
  const day = formatDay(toDateKey(deletedAt));
  return day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : day;
}

function removedIn(deletedAt: Date): string {
  const days = daysUntilPurge(deletedAt);
  if (days === 0) return 'removed today';
  return days === 1 ? 'removed tomorrow' : `removed in ${days} days`;
}

const EMPTY_FAILED: Record<'signed_out' | 'server', string> = {
  signed_out: 'Sign in first, so the sessions are removed from your account too.',
  server: "Couldn't reach the server, so nothing was removed. Try again when you're online.",
};

export default function DeletedSessionsScreen() {
  const sessions = useDeletedSessions();
  const [confirming, setConfirming] = useState(false);
  const [emptying, setEmptying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emptyAll = async () => {
    setConfirming(false);
    setEmptying(true);
    setError(null);
    const result = await emptyDeletedSessions();
    setEmptying(false);
    if (!result.ok) setError(EMPTY_FAILED[result.reason]);
  };

  return (
    <StackScreen
      title="Recently deleted"
      headerRight={
        sessions.length > 0 ? (
          <Pressable
            onPress={() => setConfirming(true)}
            disabled={emptying}
            accessibilityRole="button"
            accessibilityLabel="Empty recently deleted"
            hitSlop={space.md}
          >
            <Txt variant="label" color="danger">
              Empty
            </Txt>
          </Pressable>
        ) : null
      }
    >
      <Txt variant="bodySm" color="textSecondary">
        {`Deleted sessions stay here for ${DELETED_RETENTION_DAYS} days, then are removed for good. Restore one to bring it back exactly as it was.`}
      </Txt>

      {error ? (
        <Txt variant="caption" color="danger">
          {error}
        </Txt>
      ) : null}

      {sessions.length === 0 ? (
        <EmptyState message="Nothing has been deleted." />
      ) : (
        <View style={styles.list}>
          {sessions.map((session) => {
            const title = session.trainingFocus ?? session.categoryName ?? 'Session';
            const meta = [
              formatDay(session.trainingDate),
              session.trainingFocus ? session.categoryName : null,
            ].filter(Boolean);
            return (
              <Card key={session.id}>
                <Txt variant="label" numberOfLines={2}>
                  {title}
                </Txt>
                <Txt variant="caption" color="textSecondary">
                  {meta.join(' · ')}
                </Txt>
                <Txt variant="caption" color="textSecondary">
                  {`Deleted ${deletedOn(session.deletedAt)} · ${removedIn(session.deletedAt)}`}
                </Txt>
                <View style={styles.action}>
                  <Button
                    title="Restore"
                    variant="secondary"
                    onPress={() => void restoreSession(session.id)}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      )}

      <ConfirmDialog
        visible={confirming}
        title="Delete everything for good?"
        message={`All ${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'} here will be removed from this phone and your account, with their exercises and sets. This can't be undone.`}
        confirmLabel="Delete for good"
        destructive
        onCancel={() => setConfirming(false)}
        onConfirm={() => void emptyAll()}
      />
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  action: { paddingTop: space.md },
});
