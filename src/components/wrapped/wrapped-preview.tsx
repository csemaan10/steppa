import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Icon, Text } from 'react-native-paper';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { dismissWrapped } from '@/lib/wrapped-dismiss';
import { useAppTheme, withAlpha } from '@/theme';
import { glassCard } from '@/theme/surfaces';
import { Button } from '@/ui/primitives/button';
import { shapePath } from '@/ui/surfaces/glass-shape';
import { TapCard } from '@/ui/surfaces/tap-card';

/** The sticker with the year on it. */
const BADGE = 112;
/** Where the badge comes to rest: tipped a little, like it was stuck on by hand. */
const TILT = -8;

/** A four-point sparkle, `r` from its centre to each tip. */
function sparkle(x: number, y: number, r: number): string {
  const k = r * 0.28;
  return `M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y}Q${x + k} ${y + k} ${x} ${y + r}Q${x - k} ${y + k} ${x - r} ${y}Q${x - k} ${y - k} ${x} ${y - r}Z`;
}

/**
 * Top of the Today screen while Steppa Wrapped is open (December 1 to January 1): a bold card in
 * the theme's primary container with the year on a scalloped sticker. Tap anywhere to watch, or
 * dismiss it: then a small one waits on Profile instead (WrappedProfileCard) until Wrapped closes.
 */
export function WrappedPreview({ year }: { year: number }) {
  const theme = useAppTheme();
  const reduceMotion = useReducedMotion();
  const open = () => router.push('/wrapped');
  const ink = theme.colors.onPrimaryContainer;
  // With big text the words need the card's full width, so the sticker sits above them instead.
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= 1.3;

  // The sticker turns and settles into place as the card arrives; with reduced motion it's just there.
  const settle = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (reduceMotion) return;
    settle.value = withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) });
  }, [reduceMotion, settle]);
  const badgeMotion = useAnimatedStyle(() => ({
    transform: [{ rotate: `${TILT - 24 * (1 - settle.value)}deg` }, { scale: 0.82 + 0.18 * settle.value }],
  }));

  return (
    <TapCard
      mode="contained"
      style={[styles.card, { backgroundColor: theme.colors.primaryContainer }]}
      onPress={open}
      accessibilityLabel={`Steppa Wrapped ${year}`}
      accessibilityHint="Opens your year on Steppa">
      <View style={[styles.row, stacked && styles.stacked]}>
        <View style={[styles.text, stacked && styles.textStacked]}>
          <Text variant="labelLarge" style={[styles.bold, { color: withAlpha(ink, 0.75) }]}>
            Steppa Wrapped
          </Text>
          <Text variant="headlineSmall" style={[styles.heavy, { color: ink }]}>
            Your year, wrapped
          </Text>
          <Text variant="bodyMedium" style={{ color: withAlpha(ink, 0.8) }}>
            Steps, streaks and a few surprises.
          </Text>
          <View style={styles.actions}>
            <Button mode="contained" icon="play" onPress={open} compact>
              Watch
            </Button>
            <Button
              mode="text"
              onPress={() => dismissWrapped(year)}
              textColor={ink}
              compact
              accessibilityLabel="Dismiss Steppa Wrapped">
              Dismiss
            </Button>
          </View>
        </View>

        <View style={[styles.badgeBox, stacked && styles.badgeFirst]}>
          <Svg width={BADGE + 24} height={BADGE + 24} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Path d={sparkle(14, 18, 8)} fill={ink} opacity={0.55} />
            <Path d={sparkle(BADGE + 12, BADGE + 4, 6)} fill={ink} opacity={0.4} />
          </Svg>
          <Animated.View style={[styles.badge, badgeMotion]}>
            <Svg width={BADGE} height={BADGE} style={StyleSheet.absoluteFill}>
              {/* A tight shadow under the sticker, then the sticker. */}
              <Path d={shapePath('cookie', BADGE)} fill="#000000" opacity={theme.dark ? 0.25 : 0.1} transform="translate(0 2)" />
              <Path d={shapePath('cookie', BADGE)} fill={theme.colors.primary} />
            </Svg>
            <Text
              variant="displaySmall"
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.year, styles.heavy, { color: theme.colors.onPrimary }]}>
              {year}
            </Text>
          </Animated.View>
        </View>
      </View>
    </TapCard>
  );
}

/** The small sticker on the Profile card. */
const MINI = 52;

/**
 * Profile's reminder once the Today card has been dismissed: one compact row, the year on the same
 * sticker, to watch again until Wrapped closes.
 */
export function WrappedProfileCard({ year }: { year: number }) {
  const theme = useAppTheme();
  const open = () => router.push('/wrapped');
  return (
    <TapCard
      mode="contained"
      style={glassCard(theme)}
      onPress={open}
      accessibilityLabel={`Steppa Wrapped ${year}`}
      accessibilityHint="Opens your year on Steppa">
      <View style={styles.mini}>
        <View style={[styles.miniBadge, { transform: [{ rotate: `${TILT}deg` }] }]}>
          <Svg width={MINI} height={MINI} style={StyleSheet.absoluteFill}>
            <Path d={shapePath('cookie', MINI)} fill={theme.colors.primary} />
          </Svg>
          <Text
            variant="labelLarge"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.miniYear, styles.heavy, { color: theme.colors.onPrimary }]}>
            {year}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="titleMedium" style={styles.bold}>
            Steppa Wrapped
          </Text>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Watch your year again
          </Text>
        </View>
        <Icon source="chevron-right" size={24} color={theme.colors.onSurfaceVariant} />
      </View>
    </TapCard>
  );
}
const styles = StyleSheet.create({
  // Material 3 Expressive's extra-large corners.
  card: { borderRadius: 32, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 20, paddingRight: 8, paddingVertical: 20 },
  stacked: { flexDirection: 'column-reverse', alignItems: 'flex-start', paddingRight: 20 },
  badgeFirst: { marginLeft: -12, marginTop: -12 },
  textStacked: { flex: 0 },
  text: { flex: 1, alignSelf: 'stretch', gap: 4, alignItems: 'flex-start' },
  bold: { fontWeight: '700' },
  heavy: { fontWeight: '800' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 10 },
  badgeBox: { width: BADGE + 24, height: BADGE + 24, alignItems: 'center', justifyContent: 'center' },
  badge: { width: BADGE, height: BADGE, alignItems: 'center', justifyContent: 'center' },
  year: { width: BADGE - 28, textAlign: 'center', fontVariant: ['tabular-nums'] },
  flex: { flex: 1 },
  mini: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingLeft: 14, paddingRight: 10 },
  miniBadge: { width: MINI, height: MINI, alignItems: 'center', justifyContent: 'center' },
  miniYear: { width: MINI - 14, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
