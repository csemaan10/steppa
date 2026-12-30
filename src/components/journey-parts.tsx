import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { PostcardThumb } from '@/components/postcard';
import type { Progress, Route, Stop } from '@/lib/journeys';
import { useAppTheme } from '@/theme';
import { SectionHeader } from '@/ui/primitives/section-header';

/** Pieces shared by solo journeys (the journey screen) and group journeys (a group's Journey tab). */

/** Every stop's postcard: open ones to tap, the rest showing how far away they are. */
export function PostcardCollection({ route, progress, onOpen }: { route: Route; progress: Progress; onOpen: (stop: Stop) => void }) {
  return (
    <View style={styles.section}>
      <SectionHeader title="Postcards" note={`${progress.reached} of ${route.stops.length}`} />
      <View style={styles.grid}>
        {route.stops.map((stop, i) =>
          i < progress.reached ? (
            <PostcardThumb key={stop.name} stop={stop} index={i} onPress={() => onOpen(stop)} />
          ) : (
            <PostcardThumb key={stop.name} stop={stop} index={i} kmAway={stop.km - progress.km} />
          )
        )}
      </View>
    </View>
  );
}

export function Chip({ text }: { text: string }) {
  const theme = useAppTheme();
  return (
    <View style={[styles.chip, { backgroundColor: theme.colors.secondaryContainer }]}>
      <Text variant="labelMedium" style={{ color: theme.colors.onSecondaryContainer }}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
});
