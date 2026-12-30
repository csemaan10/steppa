import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { useAppTheme } from '@/theme';

type ProgressBarProps = {
  fraction: number;
  /** Fill colour; the theme's primary by default. */
  color?: string;
  /** Track colour; surfaceVariant by default. */
  trackColor?: string;
  height?: number;
  /** Before it starts filling, in ms. */
  delay?: number;
  duration?: number;
  /** The least it shows filled, so an empty bar still has a sliver. */
  minFill?: number;
};

/** Fills from empty when it first appears, then follows new progress. */
export function ProgressBar({
  fraction,
  color,
  trackColor,
  height = 10,
  delay = 250,
  duration = 1400,
  minFill = 0.02,
}: ProgressBarProps) {
  const theme = useAppTheme();
  const fill = useSharedValue(0);
  const trackWidth = useSharedValue(0);

  useEffect(() => {
    const to = withTiming(fraction, { duration, easing: Easing.out(Easing.cubic) });
    fill.set(delay ? withDelay(delay, to) : to);
  }, [fill, fraction, delay, duration]);

  // Slides a full-width bar in rather than growing its width, so it isn't laid out every frame.
  // Hidden until the track has been measured.
  const style = useAnimatedStyle(() => ({
    opacity: trackWidth.value ? 1 : 0,
    transform: [{ translateX: -(1 - Math.max(fill.value, minFill)) * trackWidth.value }],
  }));

  const round = height / 2;
  return (
    <View
      onLayout={(e) => trackWidth.set(e.nativeEvent.layout.width)}
      style={[styles.track, { height, borderRadius: round, backgroundColor: trackColor ?? theme.colors.surfaceVariant }]}>
      <Animated.View style={[styles.fill, { borderRadius: round, backgroundColor: color ?? theme.colors.primary }, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { overflow: 'hidden' },
  fill: { height: '100%' },
});
