import { Easing } from 'react-native-reanimated';

/** Corner radii that recur across the app. */
export const radius = {
  /** Small panes: the expand transition's starting corners. */
  md: 16,
  /** Menu and leaderboard cards. */
  card: 24,
  /** A card expanded to fill the screen. */
  sheet: 28,
} as const;

/** Spacing that recurs across the app. */
export const spacing = {
  sm: 8,
  md: 12,
  /** Screen gutter. */
  lg: 16,
  xl: 24,
} as const;

export const easing = {
  /** Material's standard easing, for things appearing and leaving. */
  standard: Easing.bezier(0.2, 0, 0, 1),
} as const;
