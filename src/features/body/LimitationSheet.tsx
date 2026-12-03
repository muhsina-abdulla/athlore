import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { TextField } from '@/components/TextField';
import { Button, Chip, Txt } from '@/components/ui';
import { MUSCLE_GROUPS } from '@/db/defaultExercises';
import type { Limitation } from '@/features/body/queries';
import {
  addLimitation,
  deleteLimitation,
  endLimitation,
  reopenLimitation,
  updateLimitation,
} from '@/features/body/repo';
import { formatDay, todayKey } from '@/lib/dates';
import { space } from '@/theme/tokens';

// One tap for the common areas; anything else can be typed.
const AREAS = ['Shoulder', 'Knee', 'Lower back', 'Neck', 'Wrist', 'Elbow', 'Ankle', 'Hip'];

type Props = {
  visible: boolean;
  onClose: () => void;
  // Set when editing an existing limitation.
  limitation: Limitation | null;
};

export function LimitationSheet({ visible, onClose, limitation }: Props) {
  const [area, setArea] = useState('');
  const [groups, setGroups] = useState<string[]>([]);
  const [avoid, setAvoid] = useState('');
  const [note, setNote] = useState('');
  const [since, setSince] = useState(todayKey());
  const [pickingDate, setPickingDate] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Start from the limitation's current values each time the sheet opens.
  const [wasVisible, setWasVisible] = useState(false);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setArea(limitation?.area ?? '');
      setGroups(limitation?.muscleGroups ?? []);
      setAvoid(limitation?.avoid ?? '');
      setNote(limitation?.note ?? '');
      setSince(limitation?.since ?? todayKey());
    }
  }

  const toggleGroup = (g: string) =>
    setGroups((current) => (current.includes(g) ? current.filter((x) => x !== g) : [...current, g]));

  const save = async () => {
    const input = { area, muscleGroups: groups, avoid, note, since };
    if (limitation) await updateLimitation(limitation.id, input);
    else await addLimitation(input);
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={limitation ? 'Edit limitation' : 'New limitation'}
      footer={<Button title="Save" onPress={save} disabled={area.trim() === ''} />}
    >
      <View style={styles.body}>
        <View style={styles.chips}>
          {AREAS.map((a) => (
            <Chip key={a} label={a} selected={area === a} onPress={() => setArea(a)} />
          ))}
        </View>
        <TextField label="Area" value={area} onChangeText={setArea} placeholder="Left shoulder" />

        <View style={styles.group}>
          <Txt variant="label">Spare these muscle groups</Txt>
          <Txt variant="caption" color="textSecondary">
            Plans leave out exercises for the groups you choose.
          </Txt>
          <View style={styles.chips}>
            {MUSCLE_GROUPS.map((g) => (
              <Chip key={g} label={g} check selected={groups.includes(g)} onPress={() => toggleGroup(g)} />
            ))}
          </View>
        </View>

        <TextField
          label="Movements to avoid (optional)"
          value={avoid}
          onChangeText={setAvoid}
          placeholder="Overhead pressing, posting on the arm"
          multiline
        />
        <TextField label="Note (optional)" value={note} onChangeText={setNote} multiline />

        <View style={styles.group}>
          <Txt variant="label">Since</Txt>
          <Button title={formatDay(since)} variant="secondary" icon="event" onPress={() => setPickingDate(true)} />
        </View>

        {limitation ? (
          <View style={styles.group}>
            {limitation.endedOn ? (
              <Button
                title="It's back: mark as current"
                variant="secondary"
                onPress={() => {
                  void reopenLimitation(limitation.id);
                  onClose();
                }}
              />
            ) : (
              <Button
                title="It's better: end it today"
                variant="secondary"
                onPress={() => {
                  void endLimitation(limitation.id, todayKey());
                  onClose();
                }}
              />
            )}
            <Button title="Delete" variant="danger" onPress={() => setConfirmingDelete(true)} />
          </View>
        ) : null}
      </View>

      <DatePickerSheet
        visible={pickingDate}
        title="Since"
        value={since}
        onClose={() => setPickingDate(false)}
        onPick={(key) => {
          setSince(key);
          setPickingDate(false);
        }}
      />

      <ConfirmDialog
        visible={confirmingDelete}
        title="Delete this limitation?"
        message="Use this for one added by mistake. To keep the history, end it instead."
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirmingDelete(false)}
        onConfirm={() => {
          setConfirmingDelete(false);
          if (limitation) void deleteLimitation(limitation.id);
          onClose();
        }}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  group: { gap: space.sm },
});
