import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Icon, Text } from 'react-native-paper';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { TREAT } from '@/components/game/colors';
import { NewBadge, SparkleBurst } from '@/components/game/game-fx';
import { gameMotion } from '@/components/game/game-motion';
import { TreatIcon } from '@/components/treat-icon';
import { shortSteps } from '@/components/world-parts';
import { usePressed } from '@/hooks/use-pressed';
import { LEVELS, type Choice } from '@/lib/world';
import { glass, useAppTheme, withAlpha, type AppTheme } from '@/theme';

/** Tiles in a row on a shelf. */
export const COLUMNS = 3;
/** The space between tiles. */
export const GAP = 10;

/**
 * Why a look can't be worn yet, each with its own corner badge: steps still to walk, a country still
 * to visit, a passport page still to fill, or a shop thing out of season.
 */
export type LockKind = 'steps' | 'souvenir' | 'keepsake' | 'season';

/** Why a look can't be worn yet: shown small under it, read out in full, and badged in the corner. */
export type Lock = { note: string; spoken: string; kind: LockKind };

export function stepsLock(level: number): Lock {
  const steps = shortSteps(LEVELS[level]!);
  return { note: steps, spoken: `unlocks at ${steps} steps`, kind: 'steps' };
}

/**
 * A tile's width: a row of them fills the screen (up to a phone's width), less `inset` of padding
 * either side altogether.
 */
export function useTileSize(columns = COLUMNS, inset = 32) {
  const { width } = useWindowDimensions();
  // Rounded down: tiles that add up to exactly the row would wrap the last one on rounding.
  return Math.floor((Math.min(width, 520) - inset - GAP * (columns - 1)) / columns) - 1;
}

/** A solid, opaque fill for what's chosen: white in light mode, a raised grey in dark. */
export function solidFill(theme: AppTheme): string {
  return theme.dark ? theme.colors.elevation.level3 : '#FFFFFF';
}

/** A look's picture: its colour as a round swatch, its emoji, or a crossed-out circle for "None". */
export function ChoiceArt({ choice, size }: { choice: Choice; size: number }) {
  const theme = useAppTheme();
  if (choice.color) {
    return <View style={[styles.swatch, { width: size, height: size, borderRadius: size / 2, backgroundColor: choice.color }]} />;
  }
  if (choice.emoji) return <Text style={{ fontSize: size * 0.8, lineHeight: size }}>{choice.emoji}</Text>;
  return (
    <View
      style={[
        styles.center,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: withAlpha(theme.colors.onSurface, 0.06) },
      ]}>
      {choice.id === 'none' ? <Icon source="cancel" size={size * 0.6} color={theme.colors.onSurfaceVariant} /> : null}
    </View>
  );
}

/** Dark ink for icons on a badge's white fill, the same in light and dark mode. */
const BADGE_INK = '#55575F';

/** Each corner badge's one meaning: its fill, icon and the icon's colour. */
function badgeFor(kind: LockKind | 'worn', theme: AppTheme): { fill: string; icon: string; ink: string } {
  switch (kind) {
    case 'worn':
      return { fill: theme.colors.primary, icon: 'check-bold', ink: '#FFFFFF' };
    case 'steps':
      return { fill: '#FFFFFF', icon: 'lock', ink: BADGE_INK };
    case 'souvenir':
      return { fill: '#D6E8FD', icon: 'airplane', ink: '#2A68B0' };
    case 'keepsake':
      return { fill: theme.colors.primaryContainer, icon: 'passport', ink: theme.colors.onPrimaryContainer };
    case 'season':
      return { fill: '#FFFFFF', icon: 'calendar', ink: BADGE_INK };
  }
}

/**
 * One look on a shelf, on the app's glass. Tapping one dips it, pops it and bursts a few sparkles
 * (the pet above twirls into it). The one being worn fills with the theme's colour, ringed and
 * ticked; a locked one is faded, with a badge in the corner saying why and a note under its name.
 */
export function ItemTile({
  choice,
  size,
  worn,
  lock,
  price,
  yours,
  trying,
  fresh,
  onPress,
  pressableWorn,
}: {
  choice: Choice;
  size: number;
  worn: boolean;
  /** Why it can't be worn yet, or null if it can. */
  lock: Lock | null;
  /** Its price in treats, for something in the shop not yet bought. */
  price?: number;
  /** Bought from the shop: it says so under its name. */
  yours?: boolean;
  /** Being tried on above. */
  trying?: boolean;
  fresh: boolean;
  onPress?: () => void;
  /** It can still be tapped while it's worn (to take a souvenir off, or to choose a colour). */
  pressableWorn?: boolean;
}) {
  const theme = useAppTheme();
  const { pressed, onPressIn, onPressOut } = usePressed();
  const pop = useSharedValue(1);
  const [burst, setBurst] = useState(0);
  const locked = lock !== null;
  const badge = worn ? badgeFor('worn', theme) : lock ? badgeFor(lock.kind, theme) : null;

  function press() {
    pop.set(withSequence(withTiming(0.86, { duration: 70 }), withTiming(1, gameMotion.pop)));
    setBurst((n) => n + 1);
    onPress?.();
  }

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: pop.value * interpolate(pressed.value, [0, 1], [1, 0.95]) }],
  }));

  const fill = theme.colors.primaryContainer;
  const spoken = lock
    ? `${choice.label}, ${lock.spoken}`
    : price !== undefined
      ? `${choice.label}, ${price} treats`
      : yours
        ? `${choice.label}, yours`
        : choice.label;

  return (
    <Pressable
      onPress={press}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      disabled={locked || (worn && !pressableWorn) || !onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: worn, disabled: locked }}
      accessibilityLabel={spoken}>
      <Animated.View
        style={[
          glass(theme, 'small'),
          styles.tile,
          { width: size },
          // The primary ring means worn, and nothing else.
          worn && {
            experimental_backgroundImage: `linear-gradient(${fill}, ${fill})`,
            borderColor: theme.colors.primary,
            borderWidth: 2,
          },
          locked && { experimental_backgroundImage: 'none', backgroundColor: withAlpha(theme.colors.onSurface, 0.04) },
          trying && { borderColor: TREAT.deep, borderWidth: 2.5 },
          style,
        ]}>
        <View style={[styles.tileArt, locked && styles.dim]}>
          <ChoiceArt choice={choice} size={choice.color ? 34 : 38} />
        </View>
        <Text
          variant="labelMedium"
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={[
            styles.tileLabel,
            { color: worn ? theme.colors.onPrimaryContainer : theme.colors.onSurface },
            locked && styles.dim,
          ]}>
          {choice.label}
        </Text>
        {lock ? (
          lock.note ? (
            <Text
              variant="labelSmall"
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              style={[styles.note, { color: theme.colors.onSurfaceVariant }]}>
              {lock.note}
            </Text>
          ) : null
        ) : price !== undefined ? (
          <View style={styles.noteRow}>
            <TreatIcon size={14} />
            <Text variant="labelMedium" style={[styles.bold, { color: TREAT.deep }]}>
              {price}
            </Text>
          </View>
        ) : yours ? (
          <Text variant="labelMedium" style={[styles.bold, { color: theme.colors.primary }]}>
            Yours
          </Text>
        ) : null}
        {badge ? (
          <View style={[styles.badge, styles.center, { backgroundColor: badge.fill }]}>
            <Icon source={badge.icon} size={12} color={badge.ink} />
          </View>
        ) : null}
        {fresh ? <NewBadge style={styles.newSpot} /> : null}
        {burst ? <SparkleBurst key={burst} count={10} radius={size * 0.55} /> : null}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bold: { fontWeight: '700' },
  center: { alignItems: 'center', justifyContent: 'center' },
  tile: {
    minHeight: 100,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderRadius: 18,
  },
  tileArt: { height: 38, alignItems: 'center', justifyContent: 'center' },
  swatch: { borderWidth: 3, borderColor: '#FFFFFF', boxShadow: '0 1px 4px rgba(0, 0, 0, 0.25)' },
  tileLabel: { textAlign: 'center' },
  dim: { opacity: 0.4 },
  note: { maxWidth: '100%', textAlign: 'center' },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: '100%' },
  // One badge in the bottom-right corner, like the passport's stamps: worn, or why it's locked.
  badge: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.15)',
  },
  newSpot: { position: 'absolute', top: -7, left: -5 },
});
