import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { Card, Icon, StackScreen, Txt } from '@/components/ui';
import { formatSet, summarizeOne, trendText } from '@/features/analytics/exerciseHistory';
import { useExerciseSetFacts } from '@/features/analytics/queries';
import { formatDateRow } from '@/lib/dates';
import { opacity, size, space } from '@/theme/tokens';

// History of one exercise: personal bests and every time it was logged, newest first.
// Analysis worked out from your sets, exactly as recorded. kg and lb are never mixed.
export default function ExerciseHistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const facts = useExerciseSetFacts();
  const summary = useMemo(() => summarizeOne(facts, id), [facts, id]);

  return (
    <StackScreen title={summary?.name ?? 'Exercise'}>
      {!summary ? (
        <EmptyState message="No sets logged for this exercise yet." />
      ) : (
        <>
          <Card>
            <Txt variant="label">Personal best</Txt>
            {summary.bests.length === 0 ? (
              <Txt variant="bodySm" color="textSecondary">
                Nothing to compare yet.
              </Txt>
            ) : (
              summary.bests.map((b) => (
                <View key={b.setId} style={styles.best}>
                  <Icon name="star" size={size.iconSm} color="accent" />
                  <Txt variant="stat">{formatSet(b)}</Txt>
                  <Txt variant="caption" color="textSecondary">
                    {formatDateRow(b.trainingDate, 'short')}
                  </Txt>
                </View>
              ))
            )}
            {summary.trend ? (
              <Txt variant="caption" color="textSecondary" style={styles.trend}>
                {trendText(summary.trend)}
              </Txt>
            ) : null}
          </Card>

          {summary.entries.map((entry) => (
            <Pressable
              key={entry.sessionExerciseId}
              onPress={() =>
                router.push({ pathname: '/session/[id]', params: { id: entry.sessionId } })
              }
              accessibilityRole="button"
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Card>
                <Txt variant="label">{formatDateRow(entry.trainingDate, 'short')}</Txt>
                {entry.rows.map((row, i) => (
                  <View key={i} style={styles.row}>
                    <Txt variant="caption" color="textTertiary" style={styles.count}>
                      {String(1 + entry.rows.slice(0, i).reduce((n, r) => n + r.count, 0))}
                    </Txt>
                    {row.count > 1 ? (
                      <Txt variant="bodySm" color="textSecondary">
                        {`${row.count} ×`}
                      </Txt>
                    ) : null}
                    <Txt variant="bodySm" style={styles.value}>
                      {row.text}
                    </Txt>
                    {row.isBest ? (
                      <View accessible accessibilityLabel="Personal best">
                        <Icon name="star" size={size.iconSm} color="accent" />
                      </View>
                    ) : null}
                  </View>
                ))}
              </Card>
            </Pressable>
          ))}

          <Txt variant="caption" color="textTertiary">
            Analysis of the sets you logged. Weights stay in the unit you recorded them in.
          </Txt>
        </>
      )}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  best: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.sm },
  trend: { paddingTop: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingTop: space.sm },
  count: { width: size.dateColumn },
  value: { flex: 1 },
  pressed: { opacity: opacity.pressed },
});
