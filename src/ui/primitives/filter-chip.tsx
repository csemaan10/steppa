import { ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from 'react-native-paper';

import { useAppTheme, withAlpha } from '@/theme';
import { glass } from '@/theme/surfaces';
import { PressableScale } from '@/ui/primitives/pressable-scale';

/**
 * A filter chip. A main one is filled with the theme's colour when chosen; a `small` one is outlined,
 * and tinted when chosen.
 */
export function FilterChip({
  label,
  selected,
  small,
  onPress,
}: {
  label: string;
  selected: boolean;
  small?: boolean;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  const look = small
    ? {
        borderWidth: 1,
        borderColor: selected ? theme.colors.primary : theme.colors.outline,
        backgroundColor: selected ? withAlpha(theme.colors.primary, 0.12) : 'transparent',
      }
    : selected
      ? { backgroundColor: theme.colors.primary }
      : glass(theme, 'small');
  return (
    <PressableScale
      onPress={onPress}
      pressedScale={0.94}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.chip, small && styles.smallChip, look]}>
      <Text
        variant={small ? 'labelMedium' : 'labelLarge'}
        style={[
          styles.bold,
          {
            color: small
              ? selected
                ? theme.colors.primary
                : theme.colors.onSurfaceVariant
              : selected
                ? theme.colors.onPrimary
                : theme.colors.onSurface,
          },
        ]}>
        {label}
      </Text>
    </PressableScale>
  );
}

/** "All time" and then a pill per year, in a row that scrolls sideways once there are many. */
export function YearFilter({
  years,
  value,
  onChange,
  small,
  style,
  contentStyle,
}: {
  years: readonly number[];
  value: number | null;
  onChange: (year: number | null) => void;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={style} contentContainerStyle={[styles.row, contentStyle]}>
      <FilterChip label="All time" small={small} selected={value === null} onPress={() => onChange(null)} />
      {years.map((y) => (
        <FilterChip key={y} label={String(y)} small={small} selected={value === y} onPress={() => onChange(y)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bold: { fontWeight: '700' },
  row: { gap: 6, alignItems: 'center' },
  // Least heights, not fixed ones, so a large text size grows the pill instead of clipping its label.
  chip: { minHeight: 34, paddingHorizontal: 14, paddingVertical: 4, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  smallChip: { minHeight: 28, paddingHorizontal: 11, paddingVertical: 3, borderRadius: 14 },
});
