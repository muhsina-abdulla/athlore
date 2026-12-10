import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Icon, SyncBadge, Txt } from '@/components/ui';
import { isSyncConfigured } from '@/lib/supabase';
import { formatDuration } from '@/features/sessions/formState';
import type { SessionRow } from '@/features/sessions/queries';
import { fromDateKey } from '@/lib/dates';
import { colors, opacity, size, space } from '@/theme/tokens';

type Month = { key: string; label: string; sessions: SessionRow[] };

// Rows arrive sorted by training date, so a single pass groups them by month.
function groupByMonth(rows: SessionRow[]): Month[] {
  const months: Month[] = [];
  for (const row of rows) {
    const key = row.trainingDate.slice(0, 7);
    const last = months[months.length - 1];
    if (last?.key === key) {
      last.sessions.push(row);
    } else {
      const label = fromDateKey(row.trainingDate).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      });
      months.push({ key, label, sessions: [row] });
    }
  }
  return months;
}

function Row({
  session,
  showDate,
  divided,
  onPress,
  onRetry,
}: {
  session: SessionRow;
  // False for further sessions on the same training day, so a day reads as one block.
  showDate: boolean;
  divided: boolean;
  onPress: () => void;
  onRetry: () => void;
}) {
  const date = fromDateKey(session.trainingDate);
  const title = session.trainingFocus ?? session.categoryName ?? 'Session';
  const meta = [
    session.trainingFocus ? session.categoryName : null,
    formatDuration(session.durationMinutes) || null,
  ].filter(Boolean);
  const spokenDate = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open session: ${title}, ${spokenDate}`}
      style={({ pressed }) => [styles.row, divided && showDate && styles.divided, pressed && styles.pressed]}
    >
      <View style={styles.date}>
        {showDate ? (
          <>
            <Txt variant="label">{date.getDate()}</Txt>
            <Txt variant="micro" color="textTertiary">
              {date.toLocaleDateString('en-US', { weekday: 'short' })}
            </Txt>
          </>
        ) : null}
      </View>
      <View style={styles.body}>
        <Txt variant="bodySm" numberOfLines={1}>
          {title}
        </Txt>
        {meta.length > 0 ? (
          <Txt variant="caption" color="textSecondary" numberOfLines={1}>
            {meta.join(' · ')}
          </Txt>
        ) : null}
        {isSyncConfigured && session.sync !== 'synced' ? (
          <View style={styles.sync}>
            <SyncBadge status={session.sync} onRetry={onRetry} />
          </View>
        ) : null}
      </View>
      {session.rating !== null ? (
        <View style={styles.rating}>
          <Icon name="star" size={size.iconSm} color="accent" />
          <Txt variant="caption" color="textSecondary">
            {session.rating}
          </Txt>
        </View>
      ) : null}
    </Pressable>
  );
}

// History as a quiet list: one card per month, one line per session, the day on the left.
export function HistoryList({
  rows,
  onOpen,
  onRetry,
}: {
  rows: SessionRow[];
  onOpen: (id: string) => void;
  onRetry: () => void;
}) {
  return (
    <>
      {groupByMonth(rows).map((month) => (
        <View key={month.key} style={styles.month}>
          <Txt variant="caption" color="textSecondary">
            {month.label}
          </Txt>
          <Card style={styles.card}>
            {month.sessions.map((s, i) => (
              <Row
                key={s.id}
                session={s}
                showDate={month.sessions[i - 1]?.trainingDate !== s.trainingDate}
                divided={i > 0}
                onPress={() => onOpen(s.id)}
                onRetry={onRetry}
              />
            ))}
          </Card>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  month: { gap: space.sm },
  card: { paddingVertical: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  divided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  pressed: { opacity: opacity.pressed },
  date: { minWidth: size.dateColumn, alignItems: 'center' },
  body: { flex: 1, gap: space.xxs },
  sync: { alignSelf: 'flex-start', paddingTop: space.xs },
  rating: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
