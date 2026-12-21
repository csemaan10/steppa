import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { Button } from '@/components/button';
import { TapCard } from '@/components/tap-card';
import { glassCard } from '@/theme';

/** Today-screen card that opens Steppa Wrapped, through December and January. */
export function WrappedPreview({ year }: { year: number }) {
  const theme = useTheme();
  const open = () => router.push('/wrapped');
  return (
    <TapCard mode="contained" style={glassCard(theme)} onPress={open} accessibilityHint="Opens your year on Steppa">
      <View style={styles.row}>
        <View style={styles.text}>
          <Text variant="titleSmall">Steppa Wrapped {year}</Text>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            Your year on Steppa, in a few screens
          </Text>
        </View>
        <Button compact mode="contained-tonal" icon="play" onPress={open}>
          Watch
        </Button>
      </View>
    </TapCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  text: { flex: 1, gap: 2 },
});
