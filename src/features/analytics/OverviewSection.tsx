import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { Card, Icon, SectionTitle, Txt } from '@/components/ui';
import { ConsistencyGrid } from '@/features/analytics/ConsistencyGrid';
import { DurationChart } from '@/features/analytics/DurationChart';
import { computeDurationTrend } from '@/features/analytics/durationTrend';
import { ExerciseList } from '@/features/analytics/ExerciseList';
import { useStatFacts } from '@/features/analytics/queries';
import { ShareRows } from '@/features/analytics/ShareRows';
import {
  computeStats,
  formatHours,
  monthLabel,
  RANGE_LABEL,
  type RangeKey,
} from '@/features/analytics/stats';
import { todayKey } from '@/lib/dates';
import { opacity, size, space } from '@/theme/tokens';

const RANGES: RangeKey[] = ['4w', '12w', 'all'];

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Txt variant="stat">{value}</Txt>
      <Txt variant="caption" color="textSecondary">
        {label}
      </Txt>
    </View>
  );
}

// Progress > Overview. Everything here is analysis: numbers worked out from the sessions
// you have logged, by training date. Nothing is generated, and nothing needs AI.
export function OverviewSection() {
  const facts = useStatFacts();
  const [range, setRange] = useState<RangeKey>('12w');
  const today = todayKey();
  const stats = useMemo(() => computeStats(facts, range, today), [facts, range, today]);
  const durationTrend = useMemo(
    () => computeDurationTrend(facts, range, today),
    [facts, range, today],
  );
  const sessionsByDay = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of facts) {
      if (f.trainingDate <= today) map.set(f.trainingDate, (map.get(f.trainingDate) ?? 0) + 1);
    }
    return map;
  }, [facts, today]);

  if (facts.length === 0) {
    return <EmptyState message="Your overview will appear once you have logged a few sessions." />;
  }

  return (
    <>
      <View style={styles.ranges}>
        {RANGES.map((r) => (
          <Pressable
            key={r}
            onPress={() => setRange(r)}
            accessibilityRole="button"
            accessibilityState={{ selected: range === r }}
            hitSlop={space.md}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Txt variant="bodySm" color={range === r ? 'accent' : 'textTertiary'}>
              {RANGE_LABEL[r]}
            </Txt>
          </Pressable>
        ))}
      </View>

      {stats.sessions === 0 ? (
        <Txt variant="bodySm" color="textSecondary">
          No sessions in this period. Try a longer range.
        </Txt>
      ) : (
        <>
          <Card>
            <View style={styles.stats}>
              <Stat value={String(stats.sessions)} label={stats.sessions === 1 ? 'session' : 'sessions'} />
              <Stat
                value={String(stats.trainingDays)}
                label={stats.trainingDays === 1 ? 'training day' : 'training days'}
              />
              <Stat value={stats.withDuration > 0 ? formatHours(stats.totalMinutes) : '–'} label="hours" />
            </View>
            {stats.withDuration < stats.sessions && stats.withDuration > 0 ? (
              <Txt variant="caption" color="textTertiary" style={styles.note}>
                {`Hours count the ${stats.withDuration} of ${stats.sessions} sessions that have a duration.`}
              </Txt>
            ) : null}
          </Card>

          {stats.withDuration > 0 ? (
            <View style={styles.section}>
              <SectionTitle title={range === 'all' ? 'Hours per month' : 'Hours per week'} />
              <Card>
                <DurationChart trend={durationTrend} />
              </Card>
            </View>
          ) : null}

          <View style={styles.section}>
            <SectionTitle title="Consistency" />
            <Card>
              <ConsistencyGrid sessionsByDay={sessionsByDay} today={today} />
            </Card>
          </View>

          {stats.byCategory.length > 0 ? (
            <View style={styles.section}>
              <SectionTitle title="By category" />
              <Card>
                <ShareRows rows={stats.byCategory} />
              </Card>
            </View>
          ) : null}

          {stats.byType.length > 0 ? (
            <View style={styles.section}>
              <SectionTitle title="By session type" />
              <Card>
                <ShareRows rows={stats.byType} />
                <Txt variant="caption" color="textTertiary" style={styles.note}>
                  A session with several types counts under each of them.
                </Txt>
              </Card>
            </View>
          ) : null}

          {stats.averageRating !== null ? (
            <View style={styles.section}>
              <SectionTitle title="Self-rating" />
              <Card>
                <View style={styles.stats}>
                  <View style={styles.stat}>
                    <View style={styles.ratingValue}>
                      <Icon name="star" size={size.iconLg} color="accent" />
                      <Txt variant="stat">{`${stats.averageRating}/10`}</Txt>
                    </View>
                    <Txt variant="caption" color="textSecondary">
                      average rating
                    </Txt>
                  </View>
                  <Stat value={String(stats.rated)} label={stats.rated === 1 ? 'rated session' : 'rated sessions'} />
                </View>
                {stats.ratingByMonth.length > 1 ? (
                  <View style={styles.months}>
                    {stats.ratingByMonth.map((m) => (
                      <View key={m.month} style={styles.month}>
                        <Txt variant="bodySm" color="textSecondary">
                          {monthLabel(m.month)}
                        </Txt>
                        <Txt variant="bodySm">{`${m.average}/10 · ${m.rated} rated`}</Txt>
                      </View>
                    ))}
                  </View>
                ) : null}
                <Txt variant="caption" color="textTertiary" style={styles.note}>
                  Ratings from your older logs keep their original numbers.
                </Txt>
              </Card>
            </View>
          ) : null}

          <ExerciseList />

          <Txt variant="caption" color="textTertiary">
            Worked out from the sessions you logged, by training date.
          </Txt>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  ranges: { flexDirection: 'row', gap: space.xl },
  pressed: { opacity: opacity.pressed },
  section: { gap: space.md },
  stats: { flexDirection: 'row', gap: space.xxl },
  stat: { gap: space.xxs },
  ratingValue: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  note: { paddingTop: space.md },
  months: { gap: space.sm, paddingTop: space.lg },
  month: { flexDirection: 'row', justifyContent: 'space-between' },
});
