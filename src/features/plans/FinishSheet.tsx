import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button, Chip, Stars, Txt } from '@/components/ui';
import type { PreparedFinish } from '@/features/plans/finish';
import { canSave, formatDuration } from '@/features/sessions/formState';
import { MoodPicker } from '@/features/sessions/MoodPicker';
import { useCategories } from '@/features/sessions/queries';
import { saveDraft, saveSession } from '@/features/sessions/repo';
import { size, space } from '@/theme/tokens';

type Props = {
  prepared: PreparedFinish | null;
  // How many items were ticked, for the summary line.
  itemCount: number;
  onClose: () => void;
};

// The quick finish right after training: rate it, pick a mood, save. Everything else
// came from the plan; "Edit full log" opens the draft in Log for anything more.
export function FinishSheet({ prepared, itemCount, onClose }: Props) {
  const categories = useCategories();
  const [rating, setRating] = useState<number | null>(null);
  const [moodScale, setMoodScale] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Start from what the draft already holds each time the sheet opens.
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openId = prepared?.sessionId ?? null;
  if (openId !== openedFor) {
    setOpenedFor(openId);
    if (prepared) {
      setRating(prepared.form.rating);
      setMoodScale(prepared.form.moodScale);
      setCategoryId(prepared.form.categoryId);
      setError(null);
    }
  }

  if (!prepared) return null;

  const form = { ...prepared.form, rating, moodScale, categoryId };
  const categoryName = categories.find((c) => c.id === categoryId)?.name;
  const summary = [
    categoryName ?? null,
    form.durationMinutes !== null ? formatDuration(form.durationMinutes) : null,
    `${itemCount} ${itemCount === 1 ? 'item' : 'items'}`,
  ]
    .filter(Boolean)
    .join(' · ');

  const save = async () => {
    if (saving || !canSave(form)) return;
    setSaving(true);
    setError(null);
    try {
      // The draft first, so it is recoverable if saving fails; saveSession then turns it
      // into the session, marks the plan done and queues it for sync.
      await saveDraft(prepared.sessionId, false, form);
      await saveSession(prepared.sessionId, form);
      onClose();
    } catch {
      setError("Couldn't save this session. Your draft is still on this phone.");
    } finally {
      setSaving(false);
    }
  };

  const editFull = async () => {
    await saveDraft(prepared.sessionId, false, form);
    onClose();
    router.push({ pathname: '/log', params: { draftId: prepared.sessionId } });
  };

  return (
    <BottomSheet
      visible
      onClose={onClose}
      title="Finish training"
      footer={
        <View style={styles.footer}>
          {error ? (
            <Txt variant="caption" color="danger">
              {error}
            </Txt>
          ) : null}
          <Button title="Save session" onPress={save} loading={saving} disabled={!canSave(form)} />
          <Button title="Edit full log" variant="quiet" onPress={editFull} disabled={saving} />
        </View>
      }
    >
      <View style={styles.body}>
        <Txt variant="bodySm" color="textSecondary">
          {summary}
        </Txt>
        {categoryId === null ? (
          <View style={styles.group}>
            <Txt variant="caption" color="textSecondary">
              Category
            </Txt>
            <View style={styles.chips}>
              {categories.map((c) => (
                <Chip key={c.id} label={c.name} onPress={() => setCategoryId(c.id)} />
              ))}
            </View>
          </View>
        ) : null}
        <View style={styles.group}>
          <Txt variant="caption" color="textSecondary">
            Session rating
          </Txt>
          <Stars value={rating} starSize={size.starInput} onChange={setRating} />
        </View>
        <View style={styles.group}>
          <Txt variant="caption" color="textSecondary">
            Post-training mood
          </Txt>
          <MoodPicker value={moodScale} onChange={setMoodScale} />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.xxl },
  group: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  footer: { gap: space.sm },
});
