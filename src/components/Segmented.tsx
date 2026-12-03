import { Pressable, StyleSheet, View } from 'react-native';

import { Txt } from '@/components/ui';
import { colors, opacity, radius, size, space } from '@/theme/tokens';

type Option<T extends string> = { key: T; label: string };

// A single pill split into equal parts, for switching between a few views.
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly Option<T>[];
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <View style={styles.root} accessibilityRole="tablist">
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={({ pressed }) => [styles.segment, selected && styles.selected, pressed && styles.pressed]}
          >
            <Txt variant="label" color={selected ? 'accent' : 'textSecondary'}>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    padding: space.xs,
    borderRadius: radius.full,
    backgroundColor: colors.card,
  },
  segment: {
    flex: 1,
    minHeight: size.touch - space.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  selected: { backgroundColor: colors.cardPressed },
  pressed: { opacity: opacity.pressed },
});
