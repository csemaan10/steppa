import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue/400Regular';
import { Oswald_300Light } from '@expo-google-fonts/oswald/300Light';
import { Oswald_400Regular } from '@expo-google-fonts/oswald/400Regular';
import { Oswald_500Medium } from '@expo-google-fonts/oswald/500Medium';
import type { TextStyle } from 'react-native';
import { MD3DarkTheme } from 'react-native-paper';

import { makeCloseButton, makeNextButton, makePageDot, type Chrome } from '@/components/wrapped/themes/parts';
import { Backdrop, Frame, Swatch, trailing } from '@/components/wrapped/themes/showdown/art';
import { C, F } from '@/components/wrapped/themes/showdown/palette';
import { Walker } from '@/components/wrapped/themes/showdown/walker';
import type { TextRole, WrappedTheme } from '@/components/wrapped/themes/types';

/**
 * Showdown: the finale of a big team-up, without anyone's names or marks. Near-black with a green
 * glow rising from below, steel type in tall condensed capitals, emerald for emphasis, frames with
 * corner brackets, and your character in a hero costume walking along the bottom as you go.
 *
 * Bebas Neue is all capitals with a tall ascent; Android cuts its tops off when the line height is
 * tight, so every display role keeps a line height of at least 1.15× its size. Oswald sits high in
 * a tall line box, so its roles use about 1.45×.
 */

const chrome: Chrome = {
  button: C.green,
  onButton: C.onGreen,
  buttonRadius: 4,
  roundFill: 'rgba(255,255,255,0.04)',
  roundBorder: C.hairline,
  roundIcon: C.steel,
  dot: C.hairline,
  dotActive: C.green,
  dotSize: { width: 12, height: 3, activeWidth: 24, radius: 0 },
  frameFill: 'rgba(255,255,255,0.03)',
  frameBorder: C.rim,
  frameRadius: 0,
};

/** The soft emerald glow round the big numbers: drawn with the text, never animated. */
const glow: TextStyle = {
  textShadowColor: C.glow,
  textShadowOffset: { width: 0, height: 0 },
  textShadowRadius: 24,
};

const text: Record<TextRole, TextStyle> = {
  header: { fontFamily: F.display, fontSize: 18, lineHeight: 24, letterSpacing: 3.6, color: C.header, textTransform: 'uppercase' },
  title: { fontFamily: F.display, fontSize: 32, lineHeight: 38, letterSpacing: 2.5, color: C.ink, textTransform: 'uppercase' },
  headline: {
    fontFamily: F.display,
    fontSize: 52,
    lineHeight: 60,
    letterSpacing: 2,
    color: C.green,
    textTransform: 'uppercase',
    ...glow,
  },
  number: {
    fontFamily: F.display,
    fontSize: 84,
    lineHeight: 98,
    letterSpacing: 1.5,
    color: C.ink,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    ...glow,
  },
  unit: {
    fontFamily: F.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: 9.8,
    color: C.green,
    textAlign: 'center',
    textTransform: 'uppercase',
    ...trailing(9.8),
  },
  eyebrow: { fontFamily: F.regular, fontSize: 14, lineHeight: 21, letterSpacing: 2.8, color: C.muted, textTransform: 'uppercase' },
  body: { fontFamily: F.light, fontSize: 17, lineHeight: 25, color: C.body },
  muted: { fontFamily: F.light, fontSize: 15, lineHeight: 22, color: C.muted },
  strong: { fontFamily: F.medium, fontSize: 17, lineHeight: 25, letterSpacing: 0.4, color: C.ink },
  label: { fontFamily: F.medium, fontSize: 12, lineHeight: 18, letterSpacing: 1.8, color: C.header, textTransform: 'uppercase' },
  button: { fontFamily: F.display, fontSize: 22, lineHeight: 28, letterSpacing: 5.3, textTransform: 'uppercase', ...trailing(5.3) },
};

export const showdown: WrappedTheme = {
  key: 'showdown',
  name: 'Showdown',
  blurb: 'Dark and green, with you in a hero suit',
  dark: true,
  fonts: { BebasNeue_400Regular, Oswald_300Light, Oswald_400Regular, Oswald_500Medium },
  // Dark Paper colours under the app's own, so nothing light leaks through (the error text, the
  // glass on the pet's badge), then Showdown's: emerald trails, bars, dots and rings on the night.
  paper: (base) => ({
    ...base,
    dark: true,
    colors: {
      ...base.colors,
      ...MD3DarkTheme.colors,
      primary: C.green,
      onPrimary: C.onGreen,
      primaryContainer: '#0F3A24',
      onPrimaryContainer: C.mint,
      secondaryContainer: '#1A2420',
      onSecondaryContainer: C.ink,
      accent: C.mint,
      accentText: C.mint,
      background: C.night,
      surface: C.surface,
      onSurface: C.ink,
      surfaceVariant: C.track,
      onSurfaceVariant: C.muted,
      outline: C.outline,
      outlineVariant: '#33433B',
      onBackground: C.ink,
    },
    blobs: ['#0F3A24', '#123B2A', '#0F3A24'],
  }),
  text,
  Backdrop,
  Frame,
  NextButton: makeNextButton(chrome, () => text.button),
  CloseButton: makeCloseButton(chrome),
  PageDot: makePageDot(chrome),
  Swatch,
  Progress: Walker,
  costumes: true,
};
