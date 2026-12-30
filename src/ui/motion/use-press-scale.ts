import { interpolate, useAnimatedStyle } from 'react-native-reanimated';

import { usePressed } from '@/ui/motion/use-pressed';

/**
 * Expressive press dip: `usePressed` plus `scale`, an animated style that shrinks to `pressedScale`
 * while held and springs back on release.
 */
export function usePressScale(pressedScale: number) {
  const press = usePressed();
  const { pressed } = press;
  const scale = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(pressed.value, [0, 1], [1, pressedScale]) }],
  }));
  return { ...press, scale };
}
