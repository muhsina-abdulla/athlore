import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Txt } from '@/components/ui';
import { LimitationSheet } from '@/features/body/LimitationSheet';
import { useLimitations, type Limitation } from '@/features/body/queries';
import { formatDay, formatDayInline } from '@/lib/dates';
import { space } from '@/theme/tokens';

function LimitationCard({ item, onPress }: { item: Limitation; onPress: () => void }) {
  const meta = item.endedOn
    ? `${formatDay(item.since)} – ${formatDayInline(item.endedOn)}`
    : `Since ${formatDayInline(item.since)}`;
  return (
    <Card onPress={onPress} accessibilityLabel={`Edit ${item.area}`}>
      <Txt variant="label" color={item.endedOn ? 'textSecondary' : 'text'}>
        {item.area}
      </Txt>
      <Txt variant="caption" color="textSecondary">
        {meta}
      </Txt>
      {item.muscleGroups.length > 0 ? (
        <Txt variant="bodySm" color="textSecondary" style={styles.line}>
          {`Spare: ${item.muscleGroups.join(', ')}`}
        </Txt>
      ) : null}
      {item.avoid ? (
        <Txt variant="bodySm" color="textSecondary" style={styles.line}>
          {`Avoid: ${item.avoid}`}
        </Txt>
      ) : null}
    </Card>
  );
}

// Only what you are working around now (plans will respect it). Ended ones are tucked
// away. Injury notes stay with their sessions in History.
// TODO(design): Body, to be rethought.
export function BodySection() {
  const all = useLimitations();
  const [sheet, setSheet] = useState<'new' | Limitation | null>(null);
  const [showPast, setShowPast] = useState(false);

  const current = all.filter((l) => !l.endedOn);
  const past = all.filter((l) => l.endedOn);

  return (
    <>
      <View style={styles.section}>
        {current.length === 0 ? (
          <Txt variant="bodySm" color="textSecondary">
            Nothing to work around right now.
          </Txt>
        ) : (
          current.map((l) => <LimitationCard key={l.id} item={l} onPress={() => setSheet(l)} />)
        )}
        <Button title="Add limitation" icon="add" variant="secondary" onPress={() => setSheet('new')} />
      </View>

      {past.length > 0 ? (
        <View style={styles.section}>
          <Button
            title={showPast ? 'Hide past' : `Past · ${past.length}`}
            variant="quiet"
            onPress={() => setShowPast((v) => !v)}
          />
          {showPast ? past.map((l) => <LimitationCard key={l.id} item={l} onPress={() => setSheet(l)} />) : null}
        </View>
      ) : null}

      <LimitationSheet
        visible={sheet !== null}
        onClose={() => setSheet(null)}
        limitation={sheet !== null && sheet !== 'new' ? sheet : null}
      />
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  line: { paddingTop: space.xs },
});
