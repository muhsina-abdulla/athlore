import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { TextField } from '@/components/TextField';
import { Button, Chip, Icon, Txt } from '@/components/ui';
import { createPlan, deletePlan, updatePlan } from '@/features/plans/repo';
import { useCategories } from '@/features/sessions/queries';
import { DURATION_PRESETS } from '@/features/sessions/formState';
import { formatDateRow, todayKey } from '@/lib/dates';
import { colors, radius, size, space } from '@/theme/tokens';

type Props = {
  visible: boolean;
  onClose: () => void;
  // Set when editing an existing plan.
  plan: {
    id: string;
    title: string;
    plannedDate: string;
    categoryId: string | null;
    durationMinutes: number | null;
  } | null;
  onCreated?: (id: string) => void;
  onDeleted?: () => void;
};

// Create a plan or change its details. Nothing is required: the title defaults.
export function PlanSheet({ visible, onClose, plan, onCreated, onDeleted }: Props) {
  const categories = useCategories();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayKey());
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [pickingDate, setPickingDate] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Start from the plan's current values each time the sheet opens.
  const [wasVisible, setWasVisible] = useState(false);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setTitle(plan?.title ?? '');
      setDate(plan?.plannedDate ?? todayKey());
      setCategoryId(plan?.categoryId ?? null);
      setDuration(plan?.durationMinutes ?? null);
    }
  }

  // Typing a title is optional: without one the plan is named after its category.
  const categoryName = categories.find((c) => c.id === categoryId)?.name;
  const fallbackTitle = categoryName ? `${categoryName} plan` : 'Training plan';

  const save = async () => {
    const input = { title: title.trim() === '' ? fallbackTitle : title, plannedDate: date, categoryId, durationMinutes: duration };
    if (plan) {
      await updatePlan(plan.id, input);
    } else {
      const id = await createPlan(input);
      if (id) onCreated?.(id);
    }
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={plan ? 'Plan details' : 'New plan'}
      footer={
        <Button title={plan ? 'Save' : 'Create plan'} onPress={save} />
      }
    >
      <View style={styles.body}>
        <TextField
          label="Title (optional)"
          value={title}
          onChangeText={setTitle}
          placeholder={fallbackTitle}
          returnKeyType="done"
          onSubmitEditing={save}
        />

        <View style={styles.group}>
          <Txt variant="caption" color="textSecondary">
            Day
          </Txt>
          <Pressable
            onPress={() => setPickingDate(true)}
            accessibilityRole="button"
            accessibilityLabel="Choose the day"
            style={styles.dateRow}
          >
            <Icon name="event" />
            <Txt variant="body" style={styles.flex}>
              {formatDateRow(date)}
            </Txt>
            <Icon name="chevron-right" />
          </Pressable>
        </View>

        <View style={styles.group}>
          <Txt variant="caption" color="textSecondary">
            Category (optional)
          </Txt>
          <View style={styles.chips}>
            {categories.map((c) => (
              <Chip
                key={c.id}
                label={c.name}
                selected={categoryId === c.id}
                onPress={() => setCategoryId(categoryId === c.id ? null : c.id)}
              />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <Txt variant="caption" color="textSecondary">
            Duration (optional)
          </Txt>
          <View style={styles.chips}>
            {DURATION_PRESETS.map((p) => (
              <Chip
                key={p.minutes}
                label={p.label}
                selected={duration === p.minutes}
                onPress={() => setDuration(duration === p.minutes ? null : p.minutes)}
              />
            ))}
          </View>
        </View>

        {plan ? (
          <Button title="Delete plan" variant="danger" onPress={() => setConfirmingDelete(true)} />
        ) : null}
      </View>

      <DatePickerSheet
        visible={pickingDate}
        value={date}
        title="Plan day"
        allowFuture
        onClose={() => setPickingDate(false)}
        onPick={setDate}
      />
      <ConfirmDialog
        visible={confirmingDelete}
        title="Delete this plan?"
        message="The plan is removed. Sessions you logged from it stay as they are."
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirmingDelete(false)}
        onConfirm={() => {
          setConfirmingDelete(false);
          if (plan) void deletePlan(plan.id);
          onClose();
          onDeleted?.();
        }}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: space.xxl },
  group: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: size.input,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.inset,
  },
});
