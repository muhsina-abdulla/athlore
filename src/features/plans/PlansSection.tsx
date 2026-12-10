import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Icon, SectionTitle, Txt } from '@/components/ui';
import { PlanSheet } from '@/features/plans/PlanSheet';
import { usePlanSummaries, type PlanSummary } from '@/features/plans/queries';
import { formatDateRow, todayKey } from '@/lib/dates';
import { space } from '@/theme/tokens';

const DONE_SHOWN = 5;

// Ask > Plans: today, upcoming and done, plus a way to make a new one.
export function PlansSection() {
  const plans = usePlanSummaries();
  const [creating, setCreating] = useState(false);
  const today = todayKey();

  const open = plans.filter((p) => p.doneAt === null);
  const todays = open.filter((p) => p.plannedDate === today);
  const upcoming = open.filter((p) => p.plannedDate > today);
  const earlier = open.filter((p) => p.plannedDate < today);
  const finished = plans
    .filter((p) => p.doneAt !== null)
    .sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))
    .slice(0, DONE_SHOWN);

  return (
    <View style={styles.section}>
      <SectionTitle
        title="Plans"
        action={plans.length > 0 ? { label: 'New plan', onPress: () => setCreating(true) } : undefined}
      />
      {plans.length === 0 ? (
        <View style={styles.empty}>
          <Txt variant="bodySm" color="textSecondary">
            Plan a session, tick it off as you train, then turn it into a log entry.
          </Txt>
          <Button title="New plan" variant="secondary" icon="add" onPress={() => setCreating(true)} />
        </View>
      ) : (
        <>
          <Group label="Today" plans={todays} />
          <Group label="Upcoming" plans={upcoming} />
          <Group label="Earlier, not done" plans={earlier} />
          <Group label="Done" plans={finished} />
        </>
      )}
      <PlanSheet
        visible={creating}
        onClose={() => setCreating(false)}
        plan={null}
        onCreated={(id) => router.push({ pathname: '/plan/[id]', params: { id, edit: '1' } })}
      />
    </View>
  );
}

function Group({ label, plans }: { label: string; plans: PlanSummary[] }) {
  if (plans.length === 0) return null;
  return (
    <View style={styles.group}>
      <Txt variant="caption" color="textSecondary">
        {label}
      </Txt>
      {plans.map((p) => (
        <Card
          key={p.id}
          onPress={() => router.push({ pathname: '/plan/[id]', params: { id: p.id } })}
          accessibilityLabel={`Open plan ${p.title}`}
        >
          <View style={styles.row}>
            <Icon name={p.doneAt !== null ? 'check-circle' : 'checklist'} color={p.doneAt !== null ? 'accent' : 'textSecondary'} />
            <View style={styles.flex}>
              <Txt variant="label" numberOfLines={1}>
                {p.title}
              </Txt>
              <Txt variant="caption" color="textSecondary">
                {[formatDateRow(p.plannedDate, 'short'), p.total > 0 ? `${p.done} of ${p.total} done` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </Txt>
            </View>
            <Icon name="chevron-right" />
          </View>
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  group: { gap: space.sm },
  empty: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1, gap: space.xxs },
});
