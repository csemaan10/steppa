// The year as dots, a row a month and a column a day of the month, for the "A dot a day" page:
// a dot's size and brightness is how close that day came to the goal, a day with nothing is a faint
// ring, and the longest run of goal days gets a ring of its own once the year has swept in. One
// Skia picture rather than hundreds of views, redrawn only while it sweeps in.

import { Canvas, PaintStyle, Picture, Skia } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Easing,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { WText } from '@/components/wrapped/themes/parts';
import type { Wrapped } from '@/lib/wrapped';

/** How long the year takes to sweep in, a month at a time. */
export const DOT_SWEEP_MS = 1300;
const GLOW_MS = 500;
const MONTHS = 'JFMAMJJASOND';
const LABEL = 18;

type Cell = { col: number; row: number; steps: number };

export type DayMap = {
  /** The months shown, as their initials, top to bottom. */
  months: string[];
  /** Every day in order, placed in its month's row. */
  cells: Cell[];
  /** The longest run of days at the goal, as indexes into cells. */
  streak: { from: string; first: number; length: number } | null;
};

export function dayMap(w: Wrapped): DayMap {
  const months: string[] = [];
  const cells: Cell[] = [];
  let lastMonth = '';
  let best: DayMap['streak'] = null;
  let runFrom = -1;
  w.days.forEach((d, i) => {
    const month = d.day.slice(0, 7);
    if (month !== lastMonth) {
      lastMonth = month;
      months.push(MONTHS[Number(d.day.slice(5, 7)) - 1]!);
    }
    cells.push({ col: Number(d.day.slice(8, 10)) - 1, row: months.length - 1, steps: d.steps });
    if (d.steps >= w.goal) {
      if (runFrom < 0) runFrom = i;
      const length = i - runFrom + 1;
      if (!best || length > best.length) best = { from: w.days[runFrom]!.day, first: runFrom, length };
    } else runFrom = -1;
  });
  return { months, cells, streak: best };
}

type Props = {
  map: DayMap;
  width: number;
  goal: number;
  play: boolean;
  delay: number;
  colors: { on: string; off: string; streak: string };
};

export function DotMap({ map, width, goal, play, delay, colors }: Props) {
  const reduceMotion = useReducedMotion();
  const cell = Math.min(14, (width - LABEL) / 31);
  const area = cell * 31;
  const rowH = Math.max(cell + 4, cell * 1.4);
  const height = rowH * map.months.length;

  // Each dot's place, size and brightness, worked out once.
  const dots = useMemo(() => {
    const first = map.streak?.first ?? -1;
    const last = map.streak ? first + map.streak.length - 1 : -2;
    return map.cells.map((c, i) => {
      const k = Math.min(1, c.steps / goal);
      return {
        x: (c.col + 0.5) * cell,
        y: (c.row + 0.5) * rowH,
        r: c.steps > 0 ? cell * (0.14 + 0.28 * k) : cell * 0.16,
        a: c.steps > 0 ? 0.35 + 0.65 * k : 0.7,
        walked: c.steps > 0,
        // The run's dots get a ring, unless the run is a single day.
        streak: last > first && i >= first && i <= last,
        row: c.row,
      };
    });
  }, [map, cell, rowH, goal]);

  const paints = useMemo(() => {
    const on = Skia.Paint();
    on.setAntiAlias(true);
    on.setColor(Skia.Color(colors.on));
    const off = Skia.Paint();
    off.setAntiAlias(true);
    off.setColor(Skia.Color(colors.off));
    off.setStyle(PaintStyle.Stroke);
    off.setStrokeWidth(1);
    const ring = Skia.Paint();
    ring.setAntiAlias(true);
    ring.setColor(Skia.Color(colors.streak));
    ring.setStyle(PaintStyle.Stroke);
    ring.setStrokeWidth(1.5);
    return { on, off, ring };
  }, [colors.on, colors.off, colors.streak]);

  // The sweep, in rows: each month's dots grow in left to right as it passes.
  const rows = map.months.length;
  const sweep = useSharedValue(0);
  const glow = useSharedValue(0);
  useEffect(() => {
    if (!play) return;
    if (reduceMotion) {
      sweep.set(rows + 1);
      glow.set(1);
      return;
    }
    sweep.set(0);
    glow.set(0);
    sweep.set(withDelay(delay, withTiming(rows + 1, { duration: DOT_SWEEP_MS, easing: Easing.out(Easing.quad) })));
    glow.set(withDelay(delay + DOT_SWEEP_MS, withTiming(1, { duration: GLOW_MS })));
  }, [play, delay, rows, reduceMotion, sweep, glow]);

  const picture = useDerivedValue(() => {
    const s = sweep.get();
    const g = glow.get();
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, area, height));
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i]!;
      // Where the sweep is along this row: a month comes in over about a row's time.
      const k = s - d.row - (d.x / area) * 0.8;
      const a = k <= 0 ? 0 : k >= 0.2 ? 1 : k / 0.2;
      if (a <= 0) continue;
      if (d.walked) {
        paints.on.setAlphaf(d.a * a);
        canvas.drawCircle(d.x, d.y, d.r * a, paints.on);
      } else {
        paints.off.setAlphaf(d.a * a);
        canvas.drawCircle(d.x, d.y, d.r * a, paints.off);
      }
      if (d.streak && g > 0) {
        paints.ring.setAlphaf(g);
        canvas.drawCircle(d.x, d.y, cell * 0.46 + (1 - g) * 3, paints.ring);
      }
    }
    return recorder.finishRecordingAsPicture();
  });

  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ width: LABEL }}>
        {map.months.map((m, i) => (
          <WText key={i} kind="label" style={[styles.month, { height: rowH, lineHeight: rowH }]}>
            {m}
          </WText>
        ))}
      </View>
      <Canvas style={{ width: area, height }}>
        <Picture picture={picture} />
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignSelf: 'center' },
  month: { fontSize: 10, letterSpacing: 0, opacity: 0.7 },
});
