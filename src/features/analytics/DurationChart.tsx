import { StyleSheet, View } from 'react-native';

import { Txt } from '@/components/ui';
import type { DurationTrend } from '@/features/analytics/durationTrend';
import { monthLabel } from '@/features/analytics/stats';
import { fromDateKey } from '@/lib/dates';
import { colors, radius, size, space } from '@/theme/tokens';

// Hours trained per week or month as quiet bars, with the plain-language summary above.
export function DurationChart({ trend }: { trend: DurationTrend }) {
  const { buckets, unit, summary } = trend;
  const most = Math.max(1, ...buckets.map((b) => b.minutes));
  const label = (start: string) =>
    unit === 'week'
      ? fromDateKey(start).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
      : monthLabel(start.slice(0, 7));

  return (
    <View style={styles.root}>
      {summary ? <Txt variant="bodySm">{summary}</Txt> : null}
      {buckets.length > 1 ? (
        <View>
          <View style={styles.bars}>
            {buckets.map((b, i) => (
              <View
                key={b.start}
                style={styles.column}
                accessible
                accessibilityLabel={`${label(b.start)}: ${Math.round((b.minutes / 60) * 10) / 10} hours`}
              >
                <View
                  style={[
                    styles.bar,
                    {
                      height: Math.max(size.progress, (b.minutes / most) * size.barMax),
                      backgroundColor: b.minutes === 0 ? colors.divider : colors.accent,
                    },
                    i === buckets.length - 1 && styles.current,
                  ]}
                />
              </View>
            ))}
          </View>
          <View style={styles.axis}>
            <Txt variant="micro" color="textTertiary">
              {label(buckets[0].start)}
            </Txt>
            <Txt variant="micro" color="textTertiary">
              {unit === 'week' ? 'This week' : 'This month'}
            </Txt>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.lg },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xs, height: size.barMax },
  column: { flex: 1, justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: radius.sm },
  // The week or month in progress is lighter, since it isn't finished.
  current: { opacity: 0.5 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: space.sm },
});
