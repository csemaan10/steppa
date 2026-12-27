import { memo, useEffect, useMemo, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { C, F } from '@/components/wrapped/themes/showdown/palette';
import type { BackdropProps } from '@/components/wrapped/themes/types';

/**
 * Showdown's scene: the night, a cool steel haze from above, an emerald glow rising from below and a
 * few faint cracks across the dark. Everything is drawn once; only the glow breathes (opacity) and the
 * cracks drift a little with the pager (translateX), both on the UI thread.
 */

/** The cracks, on the mock-up's 390 × 844 phone, scaled to the screen. */
const CRACKS: number[][] = [
  [0, 210, 120, 250, 160, 330, 250, 360, 390, 330],
  [120, 250, 134, 212],
  [160, 330, 140, 420],
  [250, 360, 300, 450, 390, 470],
  [300, 450, 284, 506],
  [0, 560, 90, 540, 130, 600],
  [390, 668, 336, 690, 322, 742],
];

function cracksPath(width: number, height: number): string {
  const sx = width / 390;
  const sy = height / 844;
  return CRACKS.map((pts) => {
    let d = '';
    for (let i = 0; i < pts.length; i += 2) d += `${i ? 'L' : 'M'}${(pts[i]! * sx).toFixed(1)} ${(pts[i + 1]! * sy).toFixed(1)}`;
    return d;
  }).join('');
}

/**
 * A CSS `radial-gradient(ellipse at 50% <at>, colour 0%, transparent <reach>)` over a box: the
 * ellipse reaches the farthest corner (√2 × the distance to the far sides), cut to `reach` of that.
 */
function Ellipse({
  id,
  width,
  height,
  at,
  reach,
  rgb,
  alpha,
}: {
  id: string;
  width: number;
  height: number;
  at: number;
  reach: number;
  rgb: string;
  alpha: number;
}) {
  const cy = at * height;
  const rx = Math.SQRT2 * (width / 2) * reach;
  const ry = Math.SQRT2 * Math.max(cy, height - cy) * reach;
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={width / 2} cy={cy} fx={width / 2} fy={cy} rx={rx} ry={ry}>
          <Stop offset="0" stopColor={rgb} stopOpacity={alpha} />
          <Stop offset="1" stopColor={rgb} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill={`url(#${id})`} />
    </Svg>
  );
}

/** Steel haze above the top edge. */
const Haze = memo(function Haze({ width, height }: { width: number; height: number }) {
  return <Ellipse id="sd-haze" width={width} height={height} at={-0.1} reach={0.5} rgb="rgb(150,168,176)" alpha={0.18} />;
});

/** The green glow rising from below the bottom edge. */
const Glow = memo(function Glow({ width, height }: { width: number; height: number }) {
  return <Ellipse id="sd-glow" width={width} height={height} at={1.05} reach={0.55} rgb="rgb(52,226,122)" alpha={0.3} />;
});

const Cracks = memo(function Cracks({ width, height }: { width: number; height: number }) {
  const d = useMemo(() => cracksPath(width, height), [width, height]);
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke="rgba(255,255,255,0.07)" strokeWidth={1} fill="none" strokeLinejoin="round" />
    </Svg>
  );
});

/** How far the cracks drift each way over the whole run of pages. */
const BLEED = 16;
/** One breath of the glow, each way. */
const BREATH_MS = 5200;

export function Backdrop({ width, height, progress, pages }: BackdropProps) {
  const reduce = useReducedMotion();
  const last = Math.max(1, pages - 1);
  const breath = useSharedValue(1);

  useEffect(() => {
    if (reduce) {
      breath.set(1);
      return;
    }
    breath.set(withRepeat(withTiming(0.7, { duration: BREATH_MS, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(breath);
  }, [reduce, breath]);

  const glow = useAnimatedStyle(() => ({ opacity: breath.value }));
  const drift = useAnimatedStyle(() => {
    const f = reduce ? 0.5 : Math.min(1, Math.max(0, progress.value / last));
    return { transform: [{ translateX: BLEED - 2 * BLEED * f }] };
  });

  return (
    <View style={[styles.night, { width, height }]}>
      <Haze width={width} height={height} />
      <Animated.View style={[StyleSheet.absoluteFill, glow]}>
        <Glow width={width} height={height} />
      </Animated.View>
      <Animated.View style={[styles.cracks, { width: width + BLEED * 2, height }, drift]}>
        <Cracks width={width + BLEED * 2} height={height} />
      </Animated.View>
    </View>
  );
}

/** A still preview: the night and a number in the number font (unused while Showdown is the only look). */
export function Swatch({ width, height }: { width: number; height: number }) {
  return (
    <View style={[styles.night, styles.swatch, { width, height }]}>
      <Text style={styles.swatchNumber}>412,903</Text>
    </View>
  );
}

/** A near-clear panel with a hairline rim and an emerald bracket on each corner. */
export function Frame({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[style, styles.frame]}>
      {children}
      <View pointerEvents="none" style={[styles.bracket, styles.topLeft]} />
      <View pointerEvents="none" style={[styles.bracket, styles.topRight]} />
      <View pointerEvents="none" style={[styles.bracket, styles.bottomLeft]} />
      <View pointerEvents="none" style={[styles.bracket, styles.bottomRight]} />
    </View>
  );
}

/** iOS adds letter spacing after the last letter too; this puts it back in the middle. */
export const trailing = (spacing: number) => (Platform.OS === 'ios' ? { paddingLeft: spacing } : null);

const styles = StyleSheet.create({
  night: { backgroundColor: C.night, overflow: 'hidden' },
  cracks: { position: 'absolute', top: 0, left: -BLEED },
  swatch: { borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  swatchNumber: {
    fontFamily: F.display,
    fontSize: 56,
    lineHeight: 66,
    letterSpacing: 1,
    color: C.ink,
    textShadowColor: C.glow,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 18,
  },
  frame: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: C.rim,
    borderRadius: 0,
    overflow: 'visible',
  },
  bracket: { position: 'absolute', width: 14, height: 14, borderColor: C.green },
  topLeft: { left: -1, top: -1, borderLeftWidth: 2, borderTopWidth: 2 },
  topRight: { right: -1, top: -1, borderRightWidth: 2, borderTopWidth: 2 },
  bottomLeft: { left: -1, bottom: -1, borderLeftWidth: 2, borderBottomWidth: 2 },
  bottomRight: { right: -1, bottom: -1, borderRightWidth: 2, borderBottomWidth: 2 },
});
