import { useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CostumeCarousel } from '@/components/wrapped/costume-carousel';
import { WRAPPED_THEMES, type WrappedThemeKey } from '@/components/wrapped/themes';
import { WrappedThemeContext } from '@/components/wrapped/themes/parts';
import type { CharacterLook } from '@/lib/character';
import type { CostumeKey } from '@/lib/costumes';
import { screenBackground, useAppTheme } from '@/theme';
import { enter, layoutMove } from '@/theme/motion';
import { glassCard } from '@/theme/surfaces';
import { Button } from '@/ui/primitives/button';
import { PressableScale } from '@/ui/primitives/pressable-scale';
import { GlassAction } from '@/ui/surfaces/glass-action';

type Props = {
  /** The look picked before, if any: it starts selected. */
  initial: WrappedThemeKey | null;
  initialCostume: CostumeKey;
  /** Your character, for trying on costumes; null while Wrapped is still loading. */
  me: { look: CharacterLook; seed: number } | null;
  onPick: (theme: WrappedThemeKey, costume: CostumeKey) => void;
  onClose: () => void;
};

const SIDES = 20;

/**
 * Before Wrapped starts (and again from its header): pick a hero costume for your character, tried
 * on live, and the look if there's more than one. The chosen one suits up from their own clothes
 * and moves; the rest stand still, so a screen full of characters stays light.
 */
export function WrappedThemePicker({ initial, initialCostume, me, onPick, onClose }: Props) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [picked, setPicked] = useState<WrappedThemeKey>(initial ?? WRAPPED_THEMES[0]!.key);
  const [costume, setCostume] = useState<CostumeKey>(initialCostume);
  const chosen = WRAPPED_THEMES.find((t) => t.key === picked)!;
  const choosingLook = WRAPPED_THEMES.length > 1;
  // The costume carousel's stage, sized so the screen fits without scrolling on a normal phone:
  // what's left after the header, footer, hint, name and blurb, dots and gaps (text grows with the
  // font scale). Wider than the screen is fine (the character is as tall as half of it); power
  // effects just run off the sides.
  const chrome = insets.top + insets.bottom + 12 + 56 + 72 + 48 + 48 + fontScale * (20 + 32 + 48);
  const stage = Math.round(Math.max(240, Math.min(width * 1.25, (height - chrome) * 2, 760)));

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
          <Animated.View entering={enter(0, reduceMotion)} layout={layoutMove} style={[styles.suit, !choosingLook && styles.centred]}>
            {choosingLook ? (
              <Text variant="titleMedium" style={[styles.bold, styles.inset]}>
                Suit up
              </Text>
            ) : null}
            <Text
              variant="bodyMedium"
              style={[styles.inset, !choosingLook && styles.center, { color: theme.colors.onSurfaceVariant }]}>
              Your character wears it on every page
            </Text>
            {me ? (
              <CostumeCarousel look={me.look} seed={me.seed} costume={costume} onChange={setCostume} stage={stage} />
            ) : (
              <ActivityIndicator style={{ height: stage / 2 }} />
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
  list: { flexGrow: 1, paddingVertical: 8, gap: 12 },
  inset: { paddingHorizontal: SIDES },
  card: { marginHorizontal: SIDES, padding: 12, gap: 10, borderRadius: 24 },
  cardText: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  suit: { gap: 12 },
  centred: { flexGrow: 1, justifyContent: 'center' },
  center: { textAlign: 'center' },
  footer: { paddingHorizontal: SIDES, paddingTop: 8 },
  buttonContent: { paddingVertical: 6 },
});
