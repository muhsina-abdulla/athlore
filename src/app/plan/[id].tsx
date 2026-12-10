// TODO(design): Plan
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Chip, Icon, ProgressBar, StackScreen, Txt } from '@/components/ui';
import { finishPlan } from '@/features/plans/finish';
import { PlanBlockCard } from '@/features/plans/PlanBlockCard';
import { PlanSheet } from '@/features/plans/PlanSheet';
import { usePlan } from '@/features/plans/queries';
import { addBlock, addItem } from '@/features/plans/repo';
import { BLOCK_LABELS, itemCounts } from '@/features/plans/types';
import { PLAN_BLOCK_TYPES } from '@/db/schema';
import { ExercisePickerSheet, type PickedExercise } from '@/features/sessions/ExercisePickerSheet';
import { formatDuration } from '@/features/sessions/formState';
import { useCategories } from '@/features/sessions/queries';
import { formatDateRow } from '@/lib/dates';
import { size, space } from '@/theme/tokens';

export default function PlanScreen() {
  const { id, edit } = useLocalSearchParams<{ id: string; edit?: string }>();
  const plan = usePlan(id);
  const categories = useCategories();
  const [editing, setEditing] = useState(edit === '1');
  const [detailsOpen, setDetailsOpen] = useState(false);
  // The block an exercise is being picked for.
  const [pickingFor, setPickingFor] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  if (!plan) {
    return (
      <StackScreen title="Plan">
        <Txt variant="body" color="textSecondary">
          This plan is no longer here.
        </Txt>
      </StackScreen>
    );
  }

  const { done, total } = itemCounts(plan.blocks);
  const category = categories.find((c) => c.id === plan.categoryId)?.name;
  const meta = [
    formatDateRow(plan.plannedDate),
    plan.durationMinutes ? formatDuration(plan.durationMinutes) : null,
    category ?? null,
  ]
    .filter(Boolean)
    .join(' · ');

  const pickExercise = (exercise: PickedExercise) => {
    if (!pickingFor) return;
    void addItem(pickingFor, {
      itemType: 'exercise',
      text: exercise.name,
      exerciseId: exercise.id,
      target: { kind: exercise.defaultKind },
    });
  };

  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    try {
      await finishPlan(plan);
    } finally {
      setFinishing(false);
    }
  };

  let footer = null;
  if (!editing && plan.doneAt === null && done > 0) {
    footer = <Button title="Finish training" loading={finishing} onPress={finish} />;
  }

  return (
    <StackScreen
      title="Plan"
      footer={footer}
      headerRight={
        plan.doneAt === null ? (
          <Pressable
            onPress={() => setEditing((e) => !e)}
            accessibilityRole="button"
            accessibilityLabel={editing ? 'Done editing' : 'Edit plan'}
            hitSlop={space.md}
          >
            <Icon name={editing ? 'check' : 'edit'} size={size.iconLg} color={editing ? 'accent' : 'textSecondary'} />
          </Pressable>
        ) : null
      }
    >
      <Card>
        <View style={styles.summary}>
          <Txt variant="section">{plan.title}</Txt>
          <Txt variant="caption" color="textSecondary">
            {meta}
          </Txt>
          {total > 0 ? (
            <>
              <ProgressBar value={done / total} />
              <Txt variant="caption" color="textSecondary">
                {`${done} of ${total} done`}
              </Txt>
            </>
          ) : null}
          {plan.doneAt !== null && plan.loggedSessionId ? (
            <Pressable
              onPress={() =>
                router.push({ pathname: '/session/[id]', params: { id: plan.loggedSessionId ?? '' } })
              }
              accessibilityRole="button"
            >
              <Txt variant="bodySm" color="accent">
                Logged. Open the session
              </Txt>
            </Pressable>
          ) : null}
          {plan.doneAt === null && plan.loggedSessionId ? (
            <Txt variant="caption" color="textSecondary">
              A draft of this training is waiting in Log. Finish training opens it.
            </Txt>
          ) : null}
        </View>
        {editing ? (
          <Button title="Edit details" variant="quiet" onPress={() => setDetailsOpen(true)} />
        ) : null}
      </Card>

      {plan.blocks.length === 0 && !editing ? (
        <View style={styles.empty}>
          <Txt variant="body" color="textSecondary">
            Nothing in this plan yet.
          </Txt>
          {plan.doneAt === null ? (
            <Button title="Add blocks" variant="secondary" onPress={() => setEditing(true)} />
          ) : null}
        </View>
      ) : null}

      {plan.blocks.map((block, i) => (
        <PlanBlockCard
          key={block.id}
          planId={plan.id}
          block={block}
          editing={editing}
          isFirst={i === 0}
          isLast={i === plan.blocks.length - 1}
          onAddExercise={() => setPickingFor(block.id)}
        />
      ))}

      {editing ? (
        <View style={styles.addBlock}>
          <Txt variant="caption" color="textSecondary">
            Add a block
          </Txt>
          <View style={styles.chips}>
            {PLAN_BLOCK_TYPES.map((type) => (
              <Chip key={type} label={BLOCK_LABELS[type]} icon="add" onPress={() => void addBlock(plan.id, type)} />
            ))}
          </View>
        </View>
      ) : null}

      <PlanSheet
        visible={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        plan={plan}
        onDeleted={() => router.back()}
      />
      <ExercisePickerSheet
        visible={pickingFor !== null}
        onClose={() => setPickingFor(null)}
        onPick={pickExercise}
      />
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  summary: { gap: space.sm },
  empty: { gap: space.md },
  addBlock: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
