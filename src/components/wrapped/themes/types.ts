import type { ComponentProps, ComponentType, ReactNode } from 'react';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import type { MaterialCommunityIcons } from '@expo/vector-icons';
import type { SharedValue } from 'react-native-reanimated';

import type { CharacterLook } from '@/lib/character';
import type { CostumeKey } from '@/lib/costumes';
import type { AppTheme } from '@/theme';

export type WrappedThemeKey = 'showdown';

/**
 * The kinds of text on the Wrapped pages. Each theme gives every role its font, size, colour and
 * any spacing or case; the pages only ever say which role a piece of text plays.
 */
export type TextRole =
  /** "Steppa Wrapped 2026" in the top bar. */
  | 'header'
  /** Page headings: "Your best day", "You showed up". */
  | 'title'
  /** A big word rather than a number: the weekday on the weekday page, the name on the share card. */
  | 'headline'
  /** The big count-up numbers. */
  | 'number'
  /** The word under a big number: "steps", "times". */
  | 'unit'
  /** A lead-in above a big number: "Since you joined on September 14, you walked". */
  | 'eyebrow'
  /** Sentences. */
  | 'body'
  /** Secondary sentences, dates and captions. */
  | 'muted'
  /** Short emphasised lines and small numbers: the pet's stat rows, share-card stats, journey names. */
  | 'strong'
  /** Small labels: "You" under a character, the weekday letters under the bars. */
  | 'label'
  /** Button labels. */
  | 'button';

export type BackdropProps = {
  width: number;
  height: number;
  /**
   * Where the pager is, in pages: 0 on the first, 1.5 halfway between the second and third. Updated on
   * the UI thread every frame of a swipe, so read it only inside worklets (useAnimatedStyle,
   * useDerivedValue), never in render.
   */
  progress: SharedValue<number>;
  /** How many pages there are, for parallax spread across the whole run. */
  pages: number;
};

export type NextButtonProps = {
  label: string;
  onPress: () => void;
  icon?: ComponentProps<typeof MaterialCommunityIcons>['name'];
  loading?: boolean;
  disabled?: boolean;
};

export type CloseButtonProps = {
  onPress: () => void;
  icon: 'close' | 'palette-outline';
  accessibilityLabel: string;
};

export type WrappedTheme = {
  key: WrappedThemeKey;
  /** Shown on the picker. */
  name: string;
  /** One short line for the picker. */
  blurb: string;
  /** Light text on a dark scene: sets the status bar, and the dark map colours via `paper`. */
  dark: boolean;
  /** Font family name → bundled font file, loaded before Wrapped shows. Only the weights used. */
  fonts: Record<string, number>;
  /**
   * The Paper theme the pages see, built from the app's own. The maps, rings, bars, dot grid and
   * pet badge take their colours from it: primary (trails, bars, rings, dots), onPrimary, accent
   * (a ring's second lap), surface/onSurface, onSurfaceVariant, outline/outlineVariant, and `dark`.
   */
  paper: (base: AppTheme) => AppTheme;
  /** Every text role's style, colour included. */
  text: Record<TextRole, TextStyle>;
  /**
   * The full-screen scene behind the header, pages and footer. It stays mounted while pages swipe
   * over it. Keep it light: still art, parallax from `progress`, and at most a slow loop or two on
   * the UI thread. No React state changing per frame.
   */
  Backdrop: ComponentType<BackdropProps>;
  /** Wraps the maps, the pet's yard and the share card. */
  Frame: ComponentType<{ children: ReactNode; style?: StyleProp<ViewStyle> }>;
  /** The footer's Next/Done button, and the share page's Share button. */
  NextButton: ComponentType<NextButtonProps>;
  /** The round buttons in the top bar: close, and change style. */
  CloseButton: ComponentType<CloseButtonProps>;
  /** One page dot; the current one is `active`. */
  PageDot: ComponentType<{ active: boolean }>;
  /** A small still preview of the theme for the picker, with a sample number in its number font. */
  Swatch?: ComponentType<{ width: number; height: number }>;
  /**
   * In place of the row of page dots, if the theme has its own way of showing how far through you
   * are (Showdown: your character walking along the bottom).
   */
  Progress?: ComponentType<ProgressProps>;
  /** The theme dresses your character in a hero costume, picked on the theme picker. */
  costumes?: boolean;
};

export type ProgressProps = {
  /** As for the backdrop: pages, on the UI thread. */
  progress: SharedValue<number>;
  pages: number;
  /** The width it has, the screen less the footer's side padding. */
  width: number;
  /** Your character, and the costume picked (null if the theme has none). */
  look: CharacterLook;
  seed: number;
  costume: CostumeKey | null;
};
