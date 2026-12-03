import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SearchField } from '@/components/SearchField';
import { Button, Icon, Txt } from '@/components/ui';
import { addCoach, removeCoach, useCoaches } from '@/features/coaches/data';
import { cleanCoachName, hasCoach, splitCoachNames, toggleCoach } from '@/features/coaches/names';
import { colors, opacity, radius, size, space } from '@/theme/tokens';

type Props = { value: string; onChange: (value: string) => void };

// One field showing who gave the feedback. Tapping it opens a searchable list, most used
// coaches first, where several can be ticked and new ones added.
export function CoachPicker({ value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const names = splitCoachNames(value);

  return (
    <View style={styles.root}>
      <Txt variant="caption" color="textSecondary">
        Coach
      </Txt>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={names.length > 0 ? `Coach: ${names.join(', ')}. Change` : 'Choose coach'}
        style={({ pressed }) => [styles.field, pressed && styles.pressed]}
      >
        <Txt variant="body" color={names.length > 0 ? 'text' : 'textTertiary'} style={styles.flex} numberOfLines={1}>
          {names.length > 0 ? names.join(', ') : 'Choose coach'}
        </Txt>
        <Icon name="expand-more" size={size.iconLg} />
      </Pressable>
      <CoachSheet visible={open} onClose={() => setOpen(false)} value={value} onChange={onChange} />
    </View>
  );
}

function CoachSheet({ visible, onClose, value, onChange }: Props & { visible: boolean; onClose: () => void }) {
  const coaches = useCoaches();
  const [query, setQuery] = useState('');
  const [removing, setRemoving] = useState<string | null>(null);

  const needle = query.trim().toLowerCase();
  const shown = needle === '' ? coaches : coaches.filter((c) => c.name.toLowerCase().includes(needle));
  const cleaned = cleanCoachName(query);
  const canAdd = cleaned !== '' && !coaches.some((c) => c.name.toLowerCase() === cleaned.toLowerCase());

  // A name on this session still shows if that coach was since removed from the list.
  const orphans = splitCoachNames(value).filter(
    (n) => !coaches.some((c) => c.name.toLowerCase() === n.toLowerCase()),
  );

  const add = async () => {
    const name = await addCoach(query);
    if (name && !hasCoach(value, name)) onChange(toggleCoach(value, name));
    setQuery('');
  };

  const close = () => {
    setQuery('');
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={close} title="Coach" footer={<Button title="Done" onPress={close} />}>
      <SearchField value={query} onChangeText={setQuery} placeholder="Search or add a coach" />

      {canAdd ? (
        <Pressable
          onPress={() => void add()}
          accessibilityRole="button"
          accessibilityLabel={`Add coach ${cleaned}`}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <Icon name="add" size={size.iconLg} color="accent" />
          <Txt variant="body" color="accent" style={styles.flex} numberOfLines={1}>
            {`Add "${cleaned}"`}
          </Txt>
        </Pressable>
      ) : null}

      {[...orphans.map((name) => ({ name, sessions: 0 })), ...shown].map((c) => {
        const selected = hasCoach(value, c.name);
        return (
          <View key={c.name} style={styles.row}>
            <Pressable
              onPress={() => onChange(toggleCoach(value, c.name))}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={c.name}
              style={styles.pick}
            >
              <Icon
                name={selected ? 'check-box' : 'check-box-outline-blank'}
                size={size.iconLg}
                color={selected ? 'accent' : 'textSecondary'}
              />
              <Txt variant="body" style={styles.flex} numberOfLines={1}>
                {c.name}
              </Txt>
              {c.sessions > 0 ? (
                <Txt variant="caption" color="textTertiary">
                  {c.sessions}
                </Txt>
              ) : null}
            </Pressable>
            <Pressable
              onPress={() => setRemoving(c.name)}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${c.name}`}
              hitSlop={space.sm}
              style={styles.remove}
            >
              <Icon name="delete-outline" size={size.iconLg} />
            </Pressable>
          </View>
        );
      })}

      {shown.length === 0 && orphans.length === 0 && !canAdd ? (
        <Txt variant="bodySm" color="textSecondary">
          No coaches yet. Type a name above to add one.
        </Txt>
      ) : null}

      <ConfirmDialog
        visible={removing !== null}
        title={`Remove "${removing ?? ''}"?`}
        message="They will no longer be offered. Sessions that name them keep the name."
        confirmLabel="Remove"
        destructive
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const name = removing;
          setRemoving(null);
          if (!name) return;
          void removeCoach(name);
          if (hasCoach(value, name)) onChange(toggleCoach(value, name));
        }}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.xs },
  flex: { flex: 1 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: size.input,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.inset,
  },
  pressed: { opacity: opacity.pressed },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: size.touch,
    gap: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  pick: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: size.touch },
  remove: { minWidth: size.touch, minHeight: size.touch, alignItems: 'center', justifyContent: 'center' },
});
