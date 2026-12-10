import { useState } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { Icon, Txt } from '@/components/ui';
import { addDays, formatDay, fromDateKey, weekStartKey } from '@/lib/dates';
import { colors, opacity, radius, size, space } from '@/theme/tokens';

const ROWS = ['Mon', '', 'Wed', '', 'Fri', '', ''];
// Weeks on screen at once: about a quarter, so the squares stay big and easy to read.
const WEEKS_PER_PAGE = 12;

type Props = {
  // Sessions per training day ('YYYY-MM-DD'), up to today.
  readonly sessionsByDay: ReadonlyMap<string, number>;
  readonly today: string;
};

function monthLabel(weekStart: string, previousWeekStart: string | null): string {
  const date = fromDateKey(weekStart);
  if (previousWeekStart && fromDateKey(previousWeekStart).getMonth() === date.getMonth()) return '';
  return date.toLocaleDateString('en-US', { month: 'short' });
}

function periodLabel(firstDay: string, lastDay: string): string {
  const a = fromDateKey(firstDay);
  const b = fromDateKey(lastDay);
  const month = (d: Date) => d.toLocaleDateString('en-US', { month: 'short' });
  if (a.getFullYear() === b.getFullYear()) return `${month(a)} – ${month(b)} ${b.getFullYear()}`;
  return `${month(a)} ${a.getFullYear()} – ${month(b)} ${b.getFullYear()}`;
}

function dayLabel(day: string, today: string): string {
  const label = formatDay(day);
  const year = fromDateKey(day).getFullYear();
  return year === fromDateKey(today).getFullYear() ? label : `${label}, ${year}`;
}

function sessionsText(count: number): string {
  if (count === 0) return 'rest day';
  return `${count} ${count === 1 ? 'session' : 'sessions'}`;
}

// A training calendar in the style of GitHub's contribution graph: a column per week and a
// square per day (Monday on top). It shows about three months at a time; the arrows move to
// earlier or later ones, so there is nothing to swipe. Brighter green means more sessions
// that day, and tapping a day tells you what it was.
export function ConsistencyGrid({ sessionsByDay, today }: Props) {
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0); // 0 is the latest weeks
  const [picked, setPicked] = useState<string | null>(null);

  const thisWeek = weekStartKey(today);
  const days = [...sessionsByDay.keys()].sort((a, b) => a.localeCompare(b));
  const firstWeek = weekStartKey(days[0] ?? today);
  const totalWeeks = Math.round((fromDateKey(thisWeek).getTime() - fromDateKey(firstWeek).getTime()) / (7 * 86400000)) + 1;
  const lastPage = Math.max(0, Math.ceil(totalWeeks / WEEKS_PER_PAGE) - 1);
  const current = Math.min(page, lastPage);

  const endWeek = addDays(thisWeek, -7 * WEEKS_PER_PAGE * current);
  const weeks = Array.from({ length: WEEKS_PER_PAGE }, (_, i) => addDays(endWeek, -7 * (WEEKS_PER_PAGE - 1 - i)));
  const periodEnd = addDays(endWeek, 6) > today ? today : addDays(endWeek, 6);

  let trainedDays = 0;
  for (const w of weeks) {
    for (let d = 0; d < 7; d++) {
      const day = addDays(w, d);
      if (day <= today && (sessionsByDay.get(day) ?? 0) > 0) trainedDays += 1;
    }
  }

  // Squares fill the width, up to a comfortable size.
  const cell = Math.min(
    size.gridCellMax,
    Math.floor((width - size.gridLabel - space.sm - space.xs * (WEEKS_PER_PAGE - 1)) / WEEKS_PER_PAGE),
  );

  const move = (by: number) => {
    setPage(Math.max(0, Math.min(lastPage, current + by)));
    setPicked(null);
  };

  const caption = picked
    ? `${dayLabel(picked, today)} · ${sessionsText(sessionsByDay.get(picked) ?? 0)}`
    : `${trainedDays} training ${trainedDays === 1 ? 'day' : 'days'} in this period. Tap a day for details.`;

  return (
    <View style={styles.root} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.nav}>
        <Pressable
          onPress={() => move(1)}
          disabled={current >= lastPage}
          accessibilityRole="button"
          accessibilityLabel="Earlier weeks"
          hitSlop={space.md}
          style={[styles.arrow, current >= lastPage && styles.arrowOff]}
        >
          <Icon name="chevron-left" size={size.iconLg} color="text" />
        </Pressable>
        <Txt variant="label">{periodLabel(weeks[0], periodEnd)}</Txt>
        <Pressable
          onPress={() => move(-1)}
          disabled={current === 0}
          accessibilityRole="button"
          accessibilityLabel="Later weeks"
          hitSlop={space.md}
          style={[styles.arrow, current === 0 && styles.arrowOff]}
        >
          <Icon name="chevron-right" size={size.iconLg} color="text" />
        </Pressable>
      </View>

      {cell > 0 ? (
        <View style={styles.chart}>
          <View style={[styles.labels, { width: size.gridLabel }]}>
            <View style={styles.monthRow} />
            {ROWS.map((name, i) => (
              <View key={i} style={{ height: cell, justifyContent: 'center' }}>
                {/* Fixed-size squares set the row height, so these tiny labels don't scale. */}
                <Txt variant="micro" color="textTertiary" maxFontSizeMultiplier={1} numberOfLines={1}>
                  {name}
                </Txt>
              </View>
            ))}
          </View>
          {weeks.map((weekStart, wi) => (
            <View key={weekStart} style={styles.week}>
              <View style={[styles.monthRow, { width: cell }]}>
                <Txt variant="micro" color="textTertiary" maxFontSizeMultiplier={1} numberOfLines={1} style={[styles.month, { width: cell * 3 }]}>
                  {monthLabel(weekStart, wi > 0 ? weeks[wi - 1] : null)}
                </Txt>
              </View>
              {ROWS.map((_, di) => {
                const day = addDays(weekStart, di);
                if (day > today) return <View key={day} style={{ width: cell, height: cell }} />;
                const count = sessionsByDay.get(day) ?? 0;
                let level: ViewStyle = styles.off;
                if (count === 1) level = styles.one;
                else if (count > 1) level = styles.many;
                return (
                  <Pressable
                    key={day}
                    onPress={() => setPicked(picked === day ? null : day)}
                    accessibilityRole="button"
                    accessibilityLabel={`${dayLabel(day, today)}: ${sessionsText(count)}`}
                    style={[
                      styles.cell,
                      level,
                      { width: cell, height: cell },
                      (day === picked || day === today) && styles.marked,
                    ]}
                  />
                );
              })}
            </View>
          ))}
        </View>
      ) : null}

      <Txt variant="caption" color={picked ? 'text' : 'textSecondary'}>
        {caption}
      </Txt>

      <View style={styles.legend}>
        <View style={[styles.swatch, styles.off]} />
        <Txt variant="micro" color="textTertiary">
          Rest
        </Txt>
        <View style={[styles.swatch, styles.one]} />
        <Txt variant="micro" color="textTertiary">
          1 session
        </Txt>
        <View style={[styles.swatch, styles.many]} />
        <Txt variant="micro" color="textTertiary">
          2 or more
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.md },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { minWidth: size.touch, minHeight: size.touch, alignItems: 'center', justifyContent: 'center' },
  arrowOff: { opacity: opacity.disabled },
  chart: { flexDirection: 'row', gap: space.xs },
  labels: { gap: space.xs },
  week: { gap: space.xs },
  monthRow: { height: space.xl, justifyContent: 'flex-end' },
  month: { position: 'absolute', bottom: 0, left: 0 },
  cell: { borderRadius: radius.sm / 2 },
  off: { backgroundColor: colors.divider },
  one: { backgroundColor: colors.accentBorder },
  many: { backgroundColor: colors.accent },
  marked: { borderWidth: 1.5, borderColor: colors.text },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  swatch: { width: size.gridSwatch, height: size.gridSwatch, borderRadius: radius.sm / 2 },
});
