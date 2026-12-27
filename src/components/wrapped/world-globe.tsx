// The year's walk as a trip round the equator: a little globe, with the distance drawn along it.

import { Canvas, Circle, Group, Path, Skia } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { Easing, useDerivedValue, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { useAppTheme, withAlpha } from '@/theme';

/** Once round the Earth at the equator, in km. */
export const EARTH_KM = 40075;

type Props = {
  km: number;
  size: number;
  /** Starts drawing the trip when true. */
  play: boolean;
  delay?: number;
};

/**
 * A globe tipped towards you, with lines of latitude and longitude, and the equator as the path:
 * the share of it walked draws in from the front, with a dot for you at the end. Past one lap the
 * whole equator is lit.
 */
export function WorldGlobe({ km, size, play, delay = 0 }: Props) {
  const theme = useAppTheme();
  const c = size / 2;
  const r = size * 0.42;
  const tilt = 0.28;
  const share = Math.min(Math.max(km / EARTH_KM, 0.015), 1);
  const t = useSharedValue(0);

  useEffect(() => {
    t.set(play ? withDelay(delay, withTiming(share, { duration: 1300, easing: Easing.out(Easing.cubic) })) : 0);
  }, [t, play, share, delay]);

  const paths = useMemo(() => {
    const grid = Skia.Path.Make();
    // Lines of longitude: ellipses squeezed sideways.
    for (const k of [0.35, 0.7]) grid.addOval(Skia.XYWHRect(c - r * k, c - r, r * 2 * k, r * 2));
    grid.moveTo(c, c - r);
    grid.lineTo(c, c + r);
    // Lines of latitude, above and below the equator.
    for (const y of [-0.55, 0.55]) {
      const half = r * Math.sqrt(1 - y * y);
      grid.addOval(Skia.XYWHRect(c - half, c + y * r - half * tilt, half * 2, half * 2 * tilt));
    }
    // The equator, starting at the front and running right, round the back and home.
    const equator = Skia.Path.Make();
    const steps = 96;
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps) * Math.PI * 2;
      const x = c + r * Math.sin(u);
      const y = c + r * tilt * Math.cos(u);
      if (i === 0) equator.moveTo(x, y);
      else equator.lineTo(x, y);
    }
    const clip = Skia.Path.Make();
    clip.addCircle(c, c, r);
    return { grid, equator, clip };
  }, [c, r]);

  const dotX = useDerivedValue(() => c + r * Math.sin(t.get() * Math.PI * 2));
  const dotY = useDerivedValue(() => c + r * tilt * Math.cos(t.get() * Math.PI * 2));
  // Round the back of the globe the dot dims, so it reads as going behind.
  const dotOpacity = useDerivedValue(() => (Math.cos(t.get() * Math.PI * 2) < 0 ? 0.45 : 1));

  const ink = theme.colors.onSurface;
  return (
    <Canvas style={{ width: size, height: size }}>
      <Circle cx={c} cy={c} r={r} color={withAlpha(theme.colors.primary, 0.16)} />
      <Group clip={paths.clip}>
        <Path path={paths.grid} style="stroke" strokeWidth={1.5} color={withAlpha(ink, 0.18)} />
      </Group>
      <Circle cx={c} cy={c} r={r} style="stroke" strokeWidth={2.5} color={withAlpha(ink, 0.35)} />
      <Path path={paths.equator} style="stroke" strokeWidth={3} strokeCap="round" color={withAlpha(ink, 0.22)} />
      <Path path={paths.equator} style="stroke" strokeWidth={7} strokeCap="round" color={theme.colors.primary} end={t} />
      <Circle cx={dotX} cy={dotY} r={size * 0.04} color={theme.colors.accent} opacity={dotOpacity} />
      <Circle cx={dotX} cy={dotY} r={size * 0.04} style="stroke" strokeWidth={2} color={ink} opacity={dotOpacity} />
    </Canvas>
  );
}
