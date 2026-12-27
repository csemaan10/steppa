import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { PressableScale } from '@/components/pressable-scale';
import { solidFill } from '@/components/shop/item-tile';
import { glass, useAppTheme } from '@/theme';

/**
 * Tabs as one segmented bar on glass, each the same width: the chosen one sits on a solid fill with
 * its name in the theme's colour, the rest are plain.
 */
export function SegmentedTabs<T extends string>({
  value,
  onChange,
  tabs,
}: {
  value: T;
  onChange: (value: T) => void;
  tabs: { value: T; label: string }[];
}) {
  const theme = useAppTheme();
  return (
    <View accessibilityRole="tablist" style={[glass(theme, 'small'), styles.bar]}>
      {tabs.map((tab) => {
        const selected = tab.value === value;
        return (
          <PressableScale
            key={tab.value}
            onPress={() => onChange(tab.value)}
            pressedScale={0.96}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[styles.segment, selected && [styles.chosen, { backgroundColor: solidFill(theme) }]]}>
            <Text
              variant="titleSmall"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={[styles.label, { color: selected ? theme.colors.primary : theme.colors.onSurfaceVariant }]}>
              {tab.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', padding: 4, borderRadius: 22 },
  segment: { flex: 1, minHeight: 38, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  chosen: { boxShadow: '0 1px 3px rgba(0, 0, 0, 0.12)' },
  label: { fontWeight: '700' },
});
