// TODO(design): Before-class brief
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { Card, Chip, SectionTitle, StackScreen, Txt } from '@/components/ui';
import { useLimitations } from '@/features/body/queries';
import { useBrief, useTrainedCategories, type BriefEntry } from '@/features/brief/queries';
import { formatDay, formatDayInline } from '@/lib/dates';
import { space } from '@/theme/tokens';

// One titled list of quoted entries; nothing at all when there are none.
function Entries({ title, entries }: { title: string; entries: BriefEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title={title} />
      {entries.map((e) => (
        <Card key={e.sessionId} onPress={() => router.push(`/session/${e.sessionId}`)} accessibilityLabel="Open session">
          <Txt variant="caption" color="textSecondary">
            {[formatDay(e.trainingDate), e.coachName].filter(Boolean).join(' · ')}
          </Txt>
          <Txt variant="bodySm" numberOfLines={6} style={styles.text}>
            {e.text}
          </Txt>
        </Card>
      ))}
    </View>
  );
}

// What to keep in mind before a class: the latest coach feedback, things to improve and
// techniques from your recent sessions in that category, plus current limitations.
// Everything is quoted from your logs.
export default function BriefScreen() {
  const trained = useTrainedCategories();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const categoryId = chosenId ?? trained[0]?.id ?? null;
  const brief = useBrief(categoryId);
  const current = useLimitations().filter((l) => !l.endedOn);

  return (
    <StackScreen title="Before class">
      {trained.length === 0 ? (
        <EmptyState message="Log a session with a category and its notes will show up here before your next class." />
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {trained.map((c) => (
              <Chip key={c.id} label={c.name} selected={c.id === categoryId} onPress={() => setChosenId(c.id)} />
            ))}
          </ScrollView>

          <View style={styles.header}>
            <Txt variant="overline" color="textSecondary">
              RECORDED
            </Txt>
            <Txt variant="caption" color="textSecondary">
              {brief.lastTrained
                ? `Quoted from your recent sessions. Last trained ${formatDayInline(brief.lastTrained)}.`
                : 'Quoted from your recent sessions.'}
            </Txt>
          </View>

          {current.length > 0 ? (
            <View style={styles.section}>
              <SectionTitle title="Working around" />
              <Card>
                {current.map((l) => (
                  <Txt key={l.id} variant="bodySm" style={styles.text}>
                    {l.avoid ? `${l.area}: avoid ${l.avoid}` : l.area}
                  </Txt>
                ))}
              </Card>
            </View>
          ) : null}

          <Entries title="Coach feedback" entries={brief.coachFeedback} />
          <Entries title="To improve" entries={brief.toImprove} />
          <Entries title="Recent techniques" entries={brief.techniques} />

          {brief.coachFeedback.length + brief.toImprove.length + brief.techniques.length === 0 ? (
            <Txt variant="bodySm" color="textSecondary">
              Nothing recorded for this category yet.
            </Txt>
          ) : null}
        </>
      )}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  chips: { gap: space.sm },
  header: { gap: space.xs },
  section: { gap: space.md },
  text: { paddingTop: space.xs },
});
