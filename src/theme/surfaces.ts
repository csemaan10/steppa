import { StyleSheet, type ViewStyle } from 'react-native';
import type { MD3Theme } from 'react-native-paper';

import { withAlpha, type AppTheme } from '@/theme';
import { radius } from '@/theme/tokens';

/**
 * Frosted glass, the same as the floating tab bar's blur: `fill` is expo-blur's tint at the bar's
 * intensity (60), with the bar's hairline outlineVariant rim. Shadows stay faint and wide; small
 * panes get only a tight one.
 */
const GLASS = {
  light: {
    fill: 'rgba(249, 249, 249, 0.47)',
    shadow: '0px 1px 3px rgba(0, 0, 0, 0.03), 0px 6px 18px rgba(0, 0, 0, 0.05)',
    smallShadow: '0px 1px 2px rgba(0, 0, 0, 0.05)',
  },
  dark: {
    fill: 'rgba(25, 25, 25, 0.41)',
    shadow: '0px 1px 3px rgba(0, 0, 0, 0.2), 0px 6px 18px rgba(0, 0, 0, 0.18)',
    smallShadow: '0px 1px 2px rgba(0, 0, 0, 0.2)',
  },
};

/** The glass colours themselves, for drawing glass in a shape of its own (see `GlassShape`). */
export function glassTokens(theme: MD3Theme) {
  return { ...(theme.dark ? GLASS.dark : GLASS.light), border: theme.colors.outlineVariant };
}

/**
 * Frosted glass without a shape: the tab bar's tint over the fixed glow background, no blur pass.
 * - `card`: menu cards.
 * - `small`: buttons and other small panes, with only a tight shadow.
 * - `strong`: nearly opaque, for a card over a dimmed screen with content behind.
 */
export function glass(theme: MD3Theme, kind: 'card' | 'small' | 'strong' = 'card'): ViewStyle {
  const g = glassTokens(theme);
  const small = kind === 'small';
  const fill = kind === 'strong' ? (theme.dark ? withAlpha(theme.colors.background, 0.8) : 'rgba(255, 255, 255, 0.8)') : g.fill;
  return {
    // Paper's iOS Surface paints its background twice, doubling a translucent fill, so it's an image.
    backgroundColor: 'transparent',
    experimental_backgroundImage: `linear-gradient(${fill}, ${fill})`,
    borderColor: g.border,
    borderWidth: StyleSheet.hairlineWidth,
    // A box shadow is only drawn outside the pane, so it doesn't smudge through the fill.
    boxShadow: small ? g.smallShadow : g.shadow,
  };
}

/** Frosted glass card, shared by every menu card. */
export function glassCard(theme: MD3Theme): ViewStyle {
  return { ...glass(theme), borderRadius: radius.card };
}

/** Solid, raised card for leaderboards, standing up off the glass around it. */
export function liftedCard(theme: MD3Theme): ViewStyle {
  return {
    backgroundColor: theme.dark ? theme.colors.elevation.level3 : theme.colors.surface,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)',
    boxShadow: theme.dark
      ? '0px 1px 3px rgba(0, 0, 0, 0.3), 0px 6px 16px rgba(0, 0, 0, 0.28)'
      : '0px 1px 3px rgba(0, 0, 0, 0.05), 0px 6px 16px rgba(0, 0, 0, 0.08)',
  };
}

/** The rim and shadow of a pane drawn with <Frost />: glass() minus the fill, which the blur brings. */
export function frostPane(theme: MD3Theme) {
  const g = glassTokens(theme);
  return {
    backgroundColor: 'transparent',
    borderColor: g.border,
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: g.shadow,
    overflow: 'hidden' as const,
  };
}

/** A solid, opaque fill for what's chosen: white in light mode, a raised grey in dark. */
export function solidFill(theme: AppTheme): string {
  return theme.dark ? theme.colors.elevation.level3 : '#FFFFFF';
}
