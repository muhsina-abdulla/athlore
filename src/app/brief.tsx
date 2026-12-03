// TODO(design): Before-class brief
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { Card, Chip, SectionTitle, StackScreen, Txt } from '@/components/ui';
import { useLimitations } from '@/features/body/queries';
import { useBrief, useTrainedCategories, type BriefEntry } from '@/features/brief/queries';
import { formatDay } from '@/lib/dates';
import { space } from '@/theme/tokens';

function Entries({ entries, empty }: { entries: BriefEntry[]; empty: string }) {
  if (entries.length === 0) {
    return (
      <Card>
        <Txt variant="bodySm" color="textSecondary">
          {empty}
        </Txt>
      </Card>
    );
  }
  return (
    <>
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
    </>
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
                ? `Quoted from your recent sessions. Last trained ${formatDay(brief.lastTrained)}.`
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

          <View style={styles.section}>
            <SectionTitle title="Coach feedback" />
            <Entries entries={brief.coachFeedback} empty="No coach feedback recorded for this category yet." />
          </View>

          <View style={styles.section}>
            <SectionTitle title="To improve" />
            <Entries entries={brief.toImprove} empty="Nothing noted to improve in this category yet." />
          </View>

          <View style={styles.section}>
            <SectionTitle title="Recent techniques" />
            <Entries entries={brief.techniques} empty="No techniques recorded for this category yet." />
          </View>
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
