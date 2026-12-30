import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Card, Text } from 'react-native-paper';

import { MedalIcon } from '@/components/award-icons';
import { medalsIn, medalYears, type MedalYear } from '@/components/medals';
import type { ProfileStats } from '@/lib/api';
import { useAppTheme } from '@/theme';
import { glassCard } from '@/theme/surfaces';
import { SwapText } from '@/ui/motion/swap-text';
import { YearFilter } from '@/ui/primitives/filter-chip';

const MEDALS = [
  { key: 'gold', label: 'Gold' },
  { key: 'silver', label: 'Silver' },
  { key: 'bronze', label: 'Bronze' },
] as const;

/** A player's medals across their groups: all time, or in the year picked from the pills. */
export function TrophyCase({ stats }: { stats: ProfileStats }) {
  const theme = useAppTheme();
  const [year, setYear] = useState<MedalYear>(null);
  const byYear = stats.medals_by_year;
  const years = useMemo(() => (byYear ? medalYears(byYear) : []), [byYear]);
  // All time comes from the profile's own totals; a year (only offered once they're known) from its row.
  const shown = year !== null && byYear ? medalsIn(byYear, year) : stats;

  return (
    <Card mode="contained" style={glassCard(theme)}>
      <Card.Title title="Trophy case" titleVariant="titleMedium" style={styles.title} />
      <Card.Content style={styles.content}>
        {byYear ? (
          <YearFilter years={years} value={year} onChange={setYear} small style={styles.pills} contentStyle={styles.pillRow} />
        ) : null}
        <View style={styles.row}>
          {MEDALS.map((m, place) => (
            <View
              key={m.key}
              accessible
              accessibilityLabel={`${shown[m.key]} ${m.label.toLowerCase()}${year === null ? '' : ` in ${year}`}`}
              style={[styles.medal, { backgroundColor: theme.colors.surface, opacity: shown[m.key] ? 1 : 0.55 }]}>
              <MedalIcon place={place} size={40} />
              {/* Crossfades to the new count when another year is picked. */}
              <SwapText variant="headlineSmall">{String(shown[m.key])}</SwapText>
              <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                {m.label}
              </Text>
            </View>
          ))}
        </View>
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { paddingTop: 12, minHeight: 56 },
  content: { gap: 12, paddingBottom: 16 },
  // The pills scroll out to the card's edges, past its padding.
  pills: { marginHorizontal: -16 },
  pillRow: { paddingHorizontal: 16 },
  row: { flexDirection: 'row', gap: 8 },
  medal: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 16, gap: 2 },
});
