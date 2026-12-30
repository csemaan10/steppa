import { DarkTheme as NavDark, DefaultTheme as NavLight, type Theme } from 'expo-router';
import { Platform, type ViewStyle } from 'react-native';
import { configureFonts, MD3DarkTheme, MD3LightTheme, useTheme, type MD3Theme } from 'react-native-paper';

import { PALETTES, type ThemeName } from '@/theme/palettes';

export { PALETTES, THEME_NAMES, type ThemeName } from '@/theme/palettes';

/** Paper MD3 theme plus a bright `accent` used for "over goal" highlights. */
export type AppTheme = MD3Theme & {
  colors: MD3Theme['colors'] & { accent: string; accentText: string };
  /** Soft glows behind the frosted glass cards, from the top-left corner down. */
  blobs: [string, string, string];
};

// Some OEM system fonts measure bold with the regular face and clip it; naming the family fixes that.
const fonts = Platform.OS === 'android' ? configureFonts({ config: { fontFamily: 'Roboto' } }) : MD3LightTheme.fonts;

export function buildTheme(name: ThemeName, dark: boolean): AppTheme {
  const palette = PALETTES[name];
  const base = dark ? MD3DarkTheme : MD3LightTheme;
  const scheme = { ...base.colors, ...(dark ? palette.dark : palette.light) };
  return {
    ...base,
    fonts,
    colors: {
      ...scheme,
      accent: dark ? palette.accent.dark : palette.accent.light,
      accentText: dark ? palette.accent.dark : palette.accent.text,
    },
    // One colour, in the palette's own primary tones (80 and 90 in light, 30 and 40 in dark).
    blobs: dark
      ? [scheme.primaryContainer, scheme.inversePrimary, scheme.primaryContainer]
      : [scheme.inversePrimary, scheme.primaryContainer, scheme.inversePrimary],
  };
}

export const useAppTheme = () => useTheme<AppTheme>();

export function toNavigationTheme(theme: MD3Theme): Theme {
  const base = theme.dark ? NavDark : NavLight;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: theme.colors.primary,
      background: theme.colors.background,
      card: theme.colors.surface,
      text: theme.colors.onSurface,
      border: theme.colors.outlineVariant,
      notification: theme.colors.error,
    },
  };
}

export const avatarColors = [
  '#006C4C',
  '#3D6373',
  '#8B5000',
  '#7D5260',
  '#4355B9',
  '#984061',
  '#0061A4',
  '#6750A4',
  '#BB1614',
  '#006A6A',
  '#4C6200',
  '#A04100',
  '#455A64',
  '#C2185B',
  '#283593',
  '#8E24AA',
  '#00838F',
  '#2E7D32',
  '#5D4037',
  '#D84315',
  '#212121',
  // Vibrant: bright and saturated, but dark enough that the white initials/icon stay readable.
  '#FF1744',
  '#F50057',
  '#FF2E93',
  '#D500F9',
  '#AA00FF',
  '#7C3AED',
  '#651FFF',
  '#3D5AFE',
  '#2962FF',
  '#0091EA',
  '#00A3A3',
  '#00A86B',
  '#2DB300',
  '#FF6D00',
  '#FF3D00',
  '#E8A200',
];

/** Applies an alpha (0–1) to a `#RRGGBB` or `rgb(a)(...)` colour. Paper's baseline purple uses rgba. */
export function withAlpha(color: string, alpha: number): string {
  if (color.startsWith('#') && color.length === 7) {
    return `${color}${Math.round(alpha * 255)
      .toString(16)
      .padStart(2, '0')}`;
  }
  const rgb = color.match(/\d+(\.\d+)?/g);
  if (rgb && rgb.length >= 3) return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
  return color;
}

/**
 * Screen background: three fixed glows of the theme colour for the glass to frost over. Each fades to
 * its own colour at zero alpha; `transparent` (black) would grey the edges.
 */
export function screenBackground(theme: AppTheme): ViewStyle {
  const strength = theme.dark ? 0.55 : 0.75;
  const [a, b, c] = theme.blobs;
  // `soften` scales a glow down: the lower ones are gentler, so the bottom half stays calm.
  const glow = (color: string, at: string, reach: number, soften = 1) =>
    `radial-gradient(circle at ${at}, ${withAlpha(color, strength * soften)} 0%, ${withAlpha(color, 0)} ${reach}%)`;
  return {
    backgroundColor: theme.colors.background,
    experimental_backgroundImage: [glow(a, '8% 4%', 55), glow(b, '100% 38%', 45, 0.8), glow(c, '12% 92%', 50, 0.6)].join(', '),
  };
}

export const transparentHeader: ViewStyle = { backgroundColor: 'transparent' };

/** A progress ring's unfilled track: a dark wash in light mode, where surfaceVariant vanishes into the glows. */
export function ringTrack(theme: MD3Theme): string {
  return theme.dark ? theme.colors.surfaceVariant : withAlpha(theme.colors.onSurface, 0.12);
}
