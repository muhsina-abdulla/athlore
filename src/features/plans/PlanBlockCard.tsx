import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { TextField } from '@/components/TextField';
import { Button, Card, Icon, Txt } from '@/components/ui';
import {
  addItem,
  deleteBlock,
  deleteItem,
  moveBlock,
  moveItem,
  renameBlock,
  setItemChecked,
  updateItem,
} from '@/features/plans/repo';
import {
  defaultItemType,
  formatTarget,
  type PlanBlockData,
  type PlanItemData,
  type PlanTarget,
} from '@/features/plans/types';
import { AMOUNT_COLUMN } from '@/features/sessions/formState';
import { colors, size, space } from '@/theme/tokens';

type Props = {
  planId: string;
  block: PlanBlockData;
  editing: boolean;
  isFirst: boolean;
  isLast: boolean;
  onAddExercise: () => void;
};

// One block of a plan. Reading: a checklist where a tap ticks the line and saves at once.
// Editing: rename, reorder and remove the block and its lines, and add new ones.
export function PlanBlockCard({ planId, block, editing, isFirst, isLast, onAddExercise }: Props) {
  const [line, setLine] = useState('');

  const addLine = async () => {
    const text = line;
    setLine('');
    await addItem(block.id, { itemType: defaultItemType(block.type), text });
  };

  return (
    <View style={styles.block}>
      <View style={styles.blockHeader}>
        {editing ? (
          <View style={styles.flex}>
            <TextField value={block.title} onChangeText={(t) => void renameBlock(block.id, t)} />
          </View>
        ) : (
          <Txt variant="section" style={styles.flex}>
            {block.title}
          </Txt>
        )}
        {editing ? (
          <View style={styles.tools}>
            <IconButton
              name="arrow-upward"
              label="Move block up"
              disabled={isFirst}
              onPress={() => void moveBlock(planId, block.id, -1)}
            />
            <IconButton
              name="arrow-downward"
              label="Move block down"
              disabled={isLast}
              onPress={() => void moveBlock(planId, block.id, 1)}
            />
            <IconButton name="delete-outline" label="Remove block" onPress={() => void deleteBlock(block.id)} />
          </View>
        ) : null}
      </View>

      <Card>
        {block.items.length === 0 && !editing ? (
          <Txt variant="caption" color="textSecondary">
            Nothing here yet.
          </Txt>
        ) : null}
        <View style={styles.items}>
          {block.items.map((item, i) =>
            editing ? (
              <EditRow
                key={item.id}
                blockId={block.id}
                item={item}
                isFirst={i === 0}
                isLast={i === block.items.length - 1}
              />
            ) : (
              <CheckRow key={item.id} item={item} />
            ),
          )}
        </View>
        {editing ? (
          <View style={styles.add}>
            <TextField
              value={line}
              onChangeText={setLine}
              placeholder="Add a line"
              returnKeyType="done"
              onSubmitEditing={addLine}
            />
            <View style={styles.addButtons}>
              <Button title="Add" variant="secondary" onPress={addLine} disabled={line.trim() === ''} style={styles.flex} />
              <Button title="Exercise" variant="secondary" icon="fitness-center" onPress={onAddExercise} style={styles.flex} />
            </View>
          </View>
        ) : null}
      </Card>
    </View>
  );
}

function CheckRow({ item }: { item: PlanItemData }) {
  const checked = item.checkedAt !== null;
  const target = formatTarget(item.target);
  return (
    <Pressable
      onPress={() => void setItemChecked(item.id, !checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={item.text}
      style={styles.checkRow}
    >
      <Icon
        name={checked ? 'check-box' : 'check-box-outline-blank'}
        size={size.iconLg}
        color={checked ? 'accent' : 'textSecondary'}
      />
      <View style={styles.flex}>
        <Txt variant="body" color={checked ? 'textSecondary' : 'text'} style={checked ? styles.done : undefined}>
          {item.text}
        </Txt>
        {target ? (
          <Txt variant="caption" color="textSecondary">
            {target}
          </Txt>
        ) : null}
      </View>
    </Pressable>
  );
}

const numberOrUndefined = (value: string): number | undefined => {
  const n = parseFloat(value.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

function EditRow({
  blockId,
  item,
  isFirst,
  isLast,
}: {
  blockId: string;
  item: PlanItemData;
  isFirst: boolean;
  isLast: boolean;
}) {
  const [text, setText] = useState(item.text);
  const [sets, setSets] = useState(item.target?.sets?.toString() ?? '');
  const [reps, setReps] = useState(item.target?.reps?.toString() ?? '');
  const [amount, setAmount] = useState(item.target?.amount?.toString() ?? '');

  const kind = item.target?.kind;
  const hasTarget = item.exerciseId !== null;
  const amountLabel = kind ? AMOUNT_COLUMN[kind] : 'Weight';

  const saveTarget = (next: { sets: string; reps: string; amount: string }) => {
    const target: PlanTarget = { kind };
    const s = numberOrUndefined(next.sets);
    const r = numberOrUndefined(next.reps);
    const a = numberOrUndefined(next.amount);
    if (s !== undefined) target.sets = Math.floor(s);
    if (r !== undefined) target.reps = Math.floor(r);
    if (a !== undefined) target.amount = a;
    void updateItem(item.id, { target });
  };

  return (
    <View style={styles.editRow}>
      <View style={styles.editTop}>
        <View style={styles.flex}>
          <TextField
            value={text}
            onChangeText={(t) => {
              setText(t);
              if (t.trim() !== '') void updateItem(item.id, { text: t });
            }}
          />
        </View>
        <View style={styles.tools}>
          <IconButton name="arrow-upward" label="Move line up" disabled={isFirst} onPress={() => void moveItem(blockId, item.id, -1)} />
          <IconButton name="arrow-downward" label="Move line down" disabled={isLast} onPress={() => void moveItem(blockId, item.id, 1)} />
          <IconButton name="close" label="Remove line" onPress={() => void deleteItem(item.id)} />
        </View>
      </View>
      {hasTarget ? (
        <View style={styles.targets}>
          <View style={styles.flex}>
            <TextField
              label="Sets"
              compact
              keyboardType="numeric"
              value={sets}
              onChangeText={(v) => {
                setSets(v);
                saveTarget({ sets: v, reps, amount });
              }}
            />
          </View>
          {kind !== 'time' && kind !== 'distance' ? (
            <View style={styles.flex}>
              <TextField
                label="Reps"
                compact
                keyboardType="numeric"
                value={reps}
                onChangeText={(v) => {
                  setReps(v);
                  saveTarget({ sets, reps: v, amount });
                }}
              />
            </View>
          ) : null}
          {amountLabel ? (
            <View style={styles.flex}>
              <TextField
                label={amountLabel}
                compact
                keyboardType="numeric"
                value={amount}
                onChangeText={(v) => {
                  setAmount(v);
                  saveTarget({ sets, reps, amount: v });
                }}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function IconButton({
  name,
  label,
  onPress,
  disabled,
}: {
  name: 'arrow-upward' | 'arrow-downward' | 'delete-outline' | 'close';
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={space.xs}
      style={[styles.iconButton, disabled && styles.dim]}
    >
      <Icon name={name} size={size.iconSm} color="textSecondary" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { gap: space.sm },
  blockHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tools: { flexDirection: 'row', alignItems: 'center' },
  iconButton: {
    width: size.touch - space.sm,
    height: size.touch - space.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dim: { opacity: 0.3 },
  items: { gap: space.md },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, minHeight: size.touch - space.sm },
  done: { textDecorationLine: 'line-through' },
  editRow: {
    gap: space.sm,
    paddingBottom: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  editTop: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  targets: { flexDirection: 'row', gap: space.sm },
  add: { gap: space.sm, marginTop: space.md },
  addButtons: { flexDirection: 'row', gap: space.sm },
});
