import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Card, Icon, Txt } from '@/components/ui';
import { formatDuration } from '@/features/sessions/formState';
import type { DraftRow } from '@/features/sessions/queries';
import { deleteDraft } from '@/features/sessions/repo';
import { resumeDraft } from '@/features/sessions/resume';
import { formatDay } from '@/lib/dates';
import { colors, opacity, size, space } from '@/theme/tokens';

// Unfinished entries: tap to resume, or delete.
export function DraftList({
  drafts,
  categories,
}: {
  drafts: DraftRow[];
  categories: { id: string; name: string }[];
}) {
  const [deleting, setDeleting] = useState<DraftRow | null>(null);

  return (
    <View style={styles.root}>
      <Txt variant="caption" color="textSecondary">
        Drafts
      </Txt>
      <Card style={styles.card}>
        {drafts.map((draft, i) => {
          const category = categories.find((c) => c.id === draft.form.categoryId)?.name;
          const title = draft.form.trainingFocus.trim() || category || 'Untitled draft';
          const meta = [
            formatDay(draft.form.trainingDate),
            draft.isEdit ? 'Unsaved changes' : null,
            title === category ? null : category,
            formatDuration(draft.form.durationMinutes) || null,
          ].filter(Boolean);
          return (
            <View key={draft.sessionId} style={[styles.row, i > 0 && styles.divided]}>
              <Pressable
                onPress={() => resumeDraft(draft)}
                accessibilityRole="button"
                accessibilityLabel={`Resume draft: ${title}`}
                style={({ pressed }) => [styles.open, pressed && styles.pressed]}
              >
                <Icon name="edit-note" color="accent" />
                <View style={styles.body}>
                  <Txt variant="bodySm" numberOfLines={1}>
                    {title}
                  </Txt>
                  <Txt variant="caption" color="textSecondary" numberOfLines={1}>
                    {meta.join(' · ')}
                  </Txt>
                </View>
              </Pressable>
              <Pressable
                onPress={() => setDeleting(draft)}
                accessibilityRole="button"
                accessibilityLabel={`Delete draft: ${title}`}
                style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
              >
                <Icon name="delete-outline" />
              </Pressable>
            </View>
          );
        })}
      </Card>

      <ConfirmDialog
        visible={deleting !== null}
        title={deleting?.isEdit ? 'Discard unsaved changes?' : 'Delete this draft?'}
        message={
          deleting?.isEdit
            ? 'The saved session stays as it was.'
            : "It hasn't been saved as a session, so it can't be restored."
        }
        confirmLabel={deleting?.isEdit ? 'Discard' : 'Delete'}
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) void deleteDraft(deleting.sessionId);
          setDeleting(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.sm },
  card: { paddingVertical: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  divided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  body: { flex: 1, gap: space.xxs },
  remove: { minWidth: size.touch, minHeight: size.touch, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: opacity.pressed },
});
