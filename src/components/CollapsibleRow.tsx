import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Icon, Txt } from '@/components/ui';
import { opacity, space } from '@/theme/tokens';

type CollapsibleRowProps = {
  title: string;
  // One quiet line under the title, open or closed.
  summary: string;
  children: ReactNode;
};

// A calm card that shows a title and a one-line summary, and opens on tap to the full
// content. Used to keep long screens short.
export function CollapsibleRow({ title, summary, children }: CollapsibleRowProps) {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${summary}`}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
      >
        <View style={styles.text}>
          <Txt variant="label">{title}</Txt>
          <Txt variant="caption" color="textSecondary">
            {summary}
          </Txt>
        </View>
        <Icon name={open ? 'expand-less' : 'expand-more'} />
      </Pressable>
      {open ? <View style={styles.body}>{children}</View> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  text: { flex: 1, gap: space.xxs },
  body: { paddingTop: space.lg },
  pressed: { opacity: opacity.pressed },
});
