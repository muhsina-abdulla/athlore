// TODO(design): Ask
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { LiftingBotIcon } from '@/components/LiftingBotIcon';
import { Card, Icon, SectionTitle, TabScreen, Txt } from '@/components/ui';
import { PlansSection } from '@/features/plans/PlansSection';
import { size, space } from '@/theme/tokens';

// "What should I know or do next?" The AI chat (ask-chat), plans and the before-class brief.
// Plans and the brief work without AI; the chat needs the ask Edge Function (docs/ai-and-planning.md).
export default function AskScreen() {
  return (
    <TabScreen title="Ask">
      <Card onPress={() => router.push('/ask-chat')} accessibilityLabel="Ask about your training">
        <View style={styles.row}>
          <LiftingBotIcon size={size.iconLg} color="accent" />
          <View style={styles.flex}>
            <Txt variant="label">Ask about your training</Txt>
            <Txt variant="caption" color="textSecondary">
              What you learned, what your coach keeps saying, how you are progressing. Answers come from
              your own logs.
            </Txt>
          </View>
          <Icon name="chevron-right" />
        </View>
      </Card>

      <PlansSection />

      <View style={styles.section}>
        <SectionTitle title="Before class" />
        <Card onPress={() => router.push('/brief')} accessibilityLabel="Open before-class brief">
          <View style={styles.row}>
            <Icon name="fact-check" />
            <View style={styles.flex}>
              <Txt variant="label">Your notes for the next class</Txt>
              <Txt variant="caption" color="textSecondary">
                Latest coach feedback, things to improve and recent techniques, by category.
              </Txt>
            </View>
            <Icon name="chevron-right" />
          </View>
        </Card>
      </View>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1, gap: space.xxs },
  section: { gap: space.md },
});
