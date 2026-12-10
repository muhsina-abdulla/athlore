// TODO(design): Ask
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Card, Icon, SectionTitle, TabScreen, Txt } from '@/components/ui';
import { PlansSection } from '@/features/plans/PlansSection';
import { space } from '@/theme/tokens';

// "What should I know or do next?" The AI chat and planner arrive in later steps (see
// docs/roadmap.md, Phases 5 and 6). Until then this tab holds what works without AI.
export default function AskScreen() {
  return (
    <TabScreen title="Ask">
      <Card>
        <View style={styles.row}>
          <Icon name="cloud-off" />
          <View style={styles.flex}>
            <Txt variant="label">{"AI isn't connected yet"}</Txt>
            <Txt variant="caption" color="textSecondary">
              Asking about your training and planning sessions will appear here. Everything else in the app
              works without it.
            </Txt>
          </View>
        </View>
      </Card>

      <PlansSection />

      <View style={styles.section}>
        <SectionTitle title="Before class" />
        <Card onPress={() => router.push('/brief')} accessibilityLabel="Open before-class brief">
          <View style={styles.row}>
            <Icon name="sports-mma" />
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
