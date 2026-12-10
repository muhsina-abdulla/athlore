import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Icon, Txt } from '@/components/ui';
import { useExerciseSetFacts } from '@/features/analytics/queries';
import { formatSet, summarizeExercises } from '@/features/analytics/exerciseHistory';
import { formatDay } from '@/lib/dates';
import { opacity, space } from '@/theme/tokens';

// Progress > Overview: a collapsed list of the exercises you have logged, most recently
// trained first. Tap one for its history. Renders nothing until a set has been logged.
export function ExerciseList() {
  const facts = useExerciseSetFacts();
  const summaries = useMemo(() => summarizeExercises(facts), [facts]);
  const [open, setOpen] = useState(false);

  if (summaries.length === 0) return null;

  return (
    <View style={styles.root}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        hitSlop={space.md}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
      >
        <Txt variant="section">Exercises</Txt>
        <View style={styles.headerRight}>
          <Txt variant="bodySm" color="textSecondary">
            {summaries.length}
          </Txt>
          <Icon name={open ? 'expand-less' : 'expand-more'} />
        </View>
      </Pressable>

      {open ? (
        <Card>
          <View style={styles.list}>
            {summaries.map((s) => (
              <Pressable
                key={s.id}
                onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: s.id } })}
                accessibilityRole="button"
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View style={styles.text}>
                  <Txt variant="bodySm" numberOfLines={1}>
                    {s.name}
                  </Txt>
                  <Txt variant="caption" color="textSecondary" numberOfLines={1}>
                    {[
                      formatDay(s.lastDate),
                      s.bests.length > 0 ? `best ${s.bests.map(formatSet).join(' · ')}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Txt>
                </View>
                <Icon name="chevron-right" />
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  list: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  text: { flex: 1, gap: space.xxs },
  pressed: { opacity: opacity.pressed },
});
