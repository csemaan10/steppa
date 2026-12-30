import type { ComponentProps } from 'react';
import type { GestureResponderEvent } from 'react-native';
import { Card } from 'react-native-paper';
import Animated from 'react-native-reanimated';

import { usePressScale } from '@/ui/motion/use-press-scale';

type TapCardProps = ComponentProps<typeof Card> & { onPress: (e: GestureResponderEvent) => void };

/**
 * A Paper card you tap to open something: dips on touch-down and springs back on release, like the
 * group cards. The dip wraps the card, so its shadow and corners scale with it.
 */
export function TapCard({ onPressIn, onPressOut, ...props }: TapCardProps) {
  const press = usePressScale(0.98);
  return (
    <Animated.View style={press.scale}>
      <Card
        {...props}
        onPressIn={(e: GestureResponderEvent) => {
          press.onPressIn();
          onPressIn?.(e);
        }}
        onPressOut={(e: GestureResponderEvent) => {
          press.onPressOut();
          onPressOut?.(e);
        }}
      />
    </Animated.View>
  );
}
