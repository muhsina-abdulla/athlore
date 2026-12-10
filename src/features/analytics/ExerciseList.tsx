import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CollapsibleRow } from '@/components/CollapsibleRow';
import { Icon, Txt } from '@/components/ui';
import { useExerciseSetFacts } from '@/features/analytics/queries';
import { formatSet, summarizeExercises } from '@/features/analytics/exerciseHistory';
import { formatDay } from '@/lib/dates';
import { opacity, space } from '@/theme/tokens';

// Progress > Overview: a collapsible row of the exercises you have logged, most recently
// trained first. Tap one for its history. Renders nothing until a set has been logged.
export function ExerciseList() {
  const facts = useExerciseSetFacts();
  const summaries = useMemo(() => summarizeExercises(facts), [facts]);
  if (summaries.length === 0) return null;

  const withBest = summaries.find((s) => s.bests.length > 0);
  const summary = [
    `${summaries.length} ${summaries.length === 1 ? 'exercise' : 'exercises'}`,
    withBest ? `best ${withBest.name} ${formatSet(withBest.bests[0])}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <CollapsibleRow title="Exercises" summary={summary}>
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
    </CollapsibleRow>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  text: { flex: 1, gap: space.xxs },
  pressed: { opacity: opacity.pressed },
});
