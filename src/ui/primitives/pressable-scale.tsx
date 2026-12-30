import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { usePressScale } from '@/ui/motion/use-press-scale';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressableScaleProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** How far it dips while held. */
  pressedScale?: number;
};

/** Expressive press feedback for big tappable things like cards: dips on touch-down, springs back on release. */
export function PressableScale({ style, pressedScale = 0.98, onPressIn, onPressOut, children, ...rest }: PressableScaleProps) {
  const press = usePressScale(pressedScale);

  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        press.onPressIn();
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        press.onPressOut();
        onPressOut?.(e);
      }}
      style={[style, press.scale]}>
      {children}
    </AnimatedPressable>
  );
}
