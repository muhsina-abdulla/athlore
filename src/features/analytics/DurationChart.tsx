import { StyleSheet, View } from 'react-native';

import { Txt } from '@/components/ui';
import type { DurationTrend } from '@/features/analytics/durationTrend';
import { formatHours, monthLabel } from '@/features/analytics/stats';
import { fromDateKey } from '@/lib/dates';
import { colors, radius, size, space } from '@/theme/tokens';

// Hours trained per week or month as quiet bars, with the plain-language summary above.
export function DurationChart({ trend, today }: { trend: DurationTrend; today: string }) {
  const { buckets, unit, summary } = trend;
  const most = Math.max(1, ...buckets.map((b) => b.minutes));
  const label = (start: string) =>
    unit === 'week'
      ? fromDateKey(start).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
      : monthLabel(start.slice(0, 7), today, true);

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
                {b.minutes > 0 ? (
                  <Txt variant="micro" color="textTertiary" numberOfLines={1} style={styles.value}>
                    {formatHours(b.minutes)}
                  </Txt>
                ) : null}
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
  // Room above the tallest bar for its hours label.
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.xs,
    height: size.barMax + space.xl,
  },
  column: { flex: 1, justifyContent: 'flex-end' },
  value: { textAlign: 'center', paddingBottom: space.xxs },
  bar: { width: '100%', borderRadius: radius.sm },
  // The week or month in progress is lighter, since it isn't finished.
  current: { opacity: 0.5 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: space.sm },
});
