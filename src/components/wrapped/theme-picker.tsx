import { useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { CharacterCanvas } from '@/components/character/character-canvas';
import { GlassAction } from '@/components/glass-action';
import { PressableScale } from '@/components/pressable-scale';
import { WRAPPED_THEMES, type WrappedThemeKey } from '@/components/wrapped/themes';
import { WrappedThemeContext } from '@/components/wrapped/themes/parts';
import type { CharacterLook } from '@/lib/character';
import { COSTUME_INFO, COSTUMES, type CostumeKey } from '@/lib/costumes';
import { glassCard, screenBackground, useAppTheme } from '@/theme';
import { enter, layoutMove } from '@/theme/motion';

type Props = {
  /** The look picked before, if any: it starts selected. */
  initial: WrappedThemeKey | null;
  initialCostume: CostumeKey;
  /** Your character, for trying on costumes; null while Wrapped is still loading. */
  me: { look: CharacterLook; seed: number } | null;
  onPick: (theme: WrappedThemeKey, costume: CostumeKey) => void;
  onClose: () => void;
};

const COLUMNS = 3;
const GAP = 10;
const SIDES = 20;

/**
 * Before Wrapped starts (and again from its header): pick a hero costume for your character, tried
 * on live, and the look if there's more than one. Only the chosen costume moves; the rest stand
 * still, so a screen full of characters stays light.
 */
export function ThemePicker({ initial, initialCostume, me, onPick, onClose }: Props) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [picked, setPicked] = useState<WrappedThemeKey>(initial ?? WRAPPED_THEMES[0]!.key);
  const [costume, setCostume] = useState<CostumeKey>(initialCostume);
  const chosen = WRAPPED_THEMES.find((t) => t.key === picked)!;
  const choosingLook = WRAPPED_THEMES.length > 1;
  const tile = Math.floor((width - SIDES * 2 - GAP * (COLUMNS - 1)) / COLUMNS);

  return (
    <View style={[styles.flex, screenBackground(theme), { paddingTop: insets.top, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.header}>
        <Text variant="titleMedium" style={[styles.flex, styles.bold]}>
          {choosingLook ? 'Pick your Wrapped' : 'Suit up'}
        </Text>
        <GlassAction icon="close" onPress={onClose} accessibilityLabel="Close" />
      </View>
      <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {choosingLook
          ? WRAPPED_THEMES.map((t) => {
              const on = t.key === picked;
              return (
                <PressableScale
                  key={t.key}
                  onPress={() => setPicked(t.key)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${t.name}. ${t.blurb}`}
                  style={[glassCard(theme), styles.card, on && { borderColor: theme.colors.primary, borderWidth: 2 }]}>
                  <WrappedThemeContext.Provider value={t}>
                    {t.Swatch ? <t.Swatch width={width - SIDES * 2 - 24} height={132} /> : null}
                  </WrappedThemeContext.Provider>
                  <View style={styles.cardText}>
                    <View style={styles.flex}>
                      <Text variant="titleMedium" style={styles.bold}>
                        {t.name}
                      </Text>
                      <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                        {t.blurb}
                      </Text>
                    </View>
                    <View style={[styles.radio, { borderColor: on ? theme.colors.primary : theme.colors.outline }]}>
                      {on ? <View style={[styles.radioDot, { backgroundColor: theme.colors.primary }]} /> : null}
                    </View>
                  </View>
                </PressableScale>
              );
            })
          : null}

        {chosen.costumes ? (
          <Animated.View entering={enter(0, reduceMotion)} layout={layoutMove} style={styles.suit}>
            {choosingLook ? (
              <Text variant="titleMedium" style={styles.bold}>
                Suit up
              </Text>
            ) : null}
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              Your character wears it through your year. {COSTUME_INFO[costume].name}:{' '}
              {COSTUME_INFO[costume].blurb.toLowerCase()}.
            </Text>
            {me ? (
              <View style={styles.grid}>
                {COSTUMES.map((c) => {
                  const on = c === costume;
                  return (
                    <PressableScale
                      key={c}
                      onPress={() => setCostume(c)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={COSTUME_INFO[c].name}
                      style={[
                        glassCard(theme),
                        styles.costume,
                        { width: tile },
                        on && { borderColor: theme.colors.primary, borderWidth: 2 },
                      ]}>
                      <CharacterCanvas
                        look={me.look}
                        seed={me.seed}
                        width={tile - 12}
                        costume={c}
                        motion={on ? 'cheer' : undefined}
                        animate={on}
                        fps={30}
                      />
                      <Text
                        variant="labelLarge"
                        numberOfLines={1}
                        style={[styles.bold, on && { color: theme.colors.primary }]}>
                        {COSTUME_INFO[c].name}
                      </Text>
                    </PressableScale>
                  );
                })}
              </View>
            ) : (
              <ActivityIndicator style={styles.loading} />
            )}
          </Animated.View>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        <Button mode="contained" onPress={() => onPick(picked, costume)} contentStyle={styles.buttonContent}>
          {initial ? 'Done' : 'Start'}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: SIDES, paddingRight: 4, paddingVertical: 8 },
  list: { paddingHorizontal: SIDES, paddingVertical: 8, gap: 12 },
  card: { padding: 12, gap: 10, borderRadius: 24 },
  cardText: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  suit: { gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  costume: { alignItems: 'center', paddingTop: 10, paddingBottom: 8, borderRadius: 20, gap: 2 },
  loading: { padding: 24 },
  footer: { paddingHorizontal: SIDES, paddingTop: 8 },
  buttonContent: { paddingVertical: 6 },
});
