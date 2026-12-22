import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';

import { MedalIcon } from '@/components/award-icons';
import { CharacterCanvas } from '@/components/character/character-canvas';
import { powerFor, UNMASK_SECONDS } from '@/components/character/rig';
import { useSceneClock } from '@/components/character/scene-common';
import { ProgressRing } from '@/components/progress-ring';
import { Confetti } from '@/components/recap/celebration';
import { DOOM_EYES_MS, DoomFigure } from '@/components/wrapped/doom';
import { DOT_SWEEP_MS, DotMap, dayMap } from '@/components/wrapped/dot-map';
import { BEAT, Reveal, Stamp, useSeen } from '@/components/wrapped/reveal';
import { useWrappedCostume, useWrappedTheme, WText } from '@/components/wrapped/themes/parts';
import { EARTH_KM, WorldGlobe } from '@/components/wrapped/world-globe';
import { StageBadge } from '@/components/world-parts';
import { WorldScene } from '@/components/world-scene';
import { useCountUp } from '@/hooks/use-count-up';
import { hashString, normalizeLook, type CharacterLook } from '@/lib/character';
import { formatSteps } from '@/lib/dates';
import { formatKm } from '@/lib/journeys';
import { timeOfDay } from '@/lib/scene-art';
import { drawWorld, stageOf, WORLDS } from '@/lib/world';
import { WEEKDAYS, type Wrapped } from '@/lib/wrapped';
import { ringTrack, useAppTheme, withAlpha } from '@/theme';
import { motion } from '@/theme/motion';

export type PageProps = { w: Wrapped; play: boolean; width: number; height: number };

const dateOf = (day: string) => new Date(`${day}T12:00:00`);
const monthDay = (day: string) => dateOf(day).toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
const longDate = (day: string) =>
  dateOf(day).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

/** A Wrapped page: its parts stacked in the middle of the screen, scrolling if a small phone needs it. */
export function Page({ children }: { children: ReactNode }) {
  return (
    <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  );
}

/** Your character's look, and the seed that keeps its idle moves its own. */
export function lookOf(w: Wrapped): { look: CharacterLook; seed: number } {
  const { podium_character, id } = w.profile;
  return { look: normalizeLook(podium_character, id), seed: (hashString(id) % 1000) / 1000 };
}

export function useMyLook(w: Wrapped): { look: CharacterLook; seed: number } {
  const { podium_character, id } = w.profile;
  const look = useMemo(() => normalizeLook(podium_character, id), [podium_character, id]);
  return { look, seed: (hashString(id) % 1000) / 1000 };
}

// ---------- 1. The big number ----------

/** Every step of the year, counting up, then how far that is along one of the journey routes. */
export function TotalPage({ w, play, width }: PageProps) {
  const costume = useWrappedCostume();
  const { look, seed } = useMyLook(w);
  const steps = useCountUp(play ? w.total : 0, 1400, BEAT * 2);
  const laps = w.km / EARTH_KM;
  const pct = laps * 100;
  const shown = pct < 10 ? pct.toFixed(1) : String(Math.round(pct));
  return (
    <Page>
      <Reveal play={play} style={styles.center}>
        <CharacterCanvas look={look} seed={seed} width={150} motion="walk" animate={play} costume={costume} />
        <WText kind="eyebrow" style={styles.centerText}>
          {w.joinedThisYear ? `Since you joined on ${monthDay(w.from)}, you walked` : `In ${w.year}, you walked`}
        </WText>
      </Reveal>
      <Reveal play={play} delay={BEAT} style={styles.center}>
        <WText kind="number">{formatSteps(steps)}</WText>
        <WText kind="unit">steps</WText>
      </Reveal>
      <Reveal play={play} delay={BEAT * 5}>
        <WText kind="body" style={styles.centerText}>
          {laps >= 1
            ? `That's ${formatKm(w.km)} km. You walked all the way around the world${laps >= 2 ? `, ${Math.floor(laps)} times` : ''}!`
            : `That's ${formatKm(w.km)} km, ${shown}% of the way around the world.`}
        </WText>
      </Reveal>
      <Reveal play={play} delay={BEAT * 6} style={styles.center}>
        <WorldGlobe km={w.km} size={Math.min(200, width - 96)} play={play} delay={BEAT * 7} />
      </Reveal>
    </Page>
  );
}

// ---------- 3. Your pet's year ----------

/** How the pet grew: its yard as it is now, its level, tricks, trips, visits and things bought. */
export function PetPage({ w, play, width }: PageProps) {
  const { Frame } = useWrappedTheme();
  const seen = useSeen(play);
  const pet = w.pet!;
  const { world, steps } = pet.status;
  const def = WORLDS[world.kind];
  const saved = world.picks[world.kind];
  const art = useMemo(() => drawWorld(world.kind, steps, saved, timeOfDay()), [world.kind, steps, saved]);
  const name = pet.name ?? 'Your pet';
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const rows = [
    {
      value: pet.levelFrom === pet.levelTo ? `Level ${pet.levelTo}` : `Level ${pet.levelFrom} → ${pet.levelTo}`,
      label: `${def.stages[stageOf(pet.levelTo)]} now`,
    },
    pet.tricks ? { value: plural(pet.tricks, 'trick', 'tricks'), label: 'learned' } : null,
    pet.trips ? { value: plural(pet.trips, 'trip', 'trips'), label: plural(pet.newPlaces, 'new place', 'new places') } : null,
    pet.visits ? { value: plural(pet.visits, 'day', 'days'), label: "round at friends'" } : null,
    pet.bought ? { value: plural(pet.bought, 'new thing', 'new things'), label: 'from the shop' } : null,
  ].filter((r): r is { value: string; label: string } => !!r);

  return (
    <Page>
      <Reveal play={play} style={styles.center}>
        <WText kind="title" style={styles.centerText}>
          {name}&apos;s year
        </WText>
      </Reveal>
      <Reveal play={play} delay={BEAT}>
        {seen ? (
          <Frame>
            <WorldScene art={art} width={width - 50} animate={play} radius={0} />
            <StageBadge def={def} level={pet.levelTo} />
          </Frame>
        ) : (
          <View style={{ width: width - 48, aspectRatio: 1.4 }} />
        )}
      </Reveal>
      <View style={styles.rows}>
        {rows.map((r, i) => (
          <Reveal key={r.value} play={play} delay={BEAT * (4 + i)} style={styles.row}>
            <WText kind="strong" style={styles.rowValue}>
              {r.value}
            </WText>
            <WText kind="muted" style={styles.rowLabel}>
              {r.label}
            </WText>
          </Reveal>
        ))}
      </View>
    </Page>
  );
}

// ---------- 4. Best day ----------

/** The year's biggest day, with your character cheering and confetti. */
export function BestDayPage({ w, play, width, height }: PageProps) {
  const costume = useWrappedCostume();
  const { look, seed } = useMyLook(w);
  const best = w.best!;
  const steps = useCountUp(play ? best.steps : 0, 1200, BEAT * 3);
  const times = best.steps / w.goal;
  return (
    <View style={styles.fill}>
      <Page>
        <Reveal play={play} style={styles.center}>
          <WText kind="title" style={styles.centerText}>
            Your best day
          </WText>
          <WText kind="muted" style={styles.centerText}>
            {longDate(best.day)}
          </WText>
        </Reveal>
        <Reveal play={play} delay={BEAT * 2} style={styles.center}>
          <CharacterCanvas look={look} seed={seed} width={220} motion="speedster" animate={play} costume={costume} />
        </Reveal>
        <Reveal play={play} delay={BEAT * 3} style={styles.center}>
          <WText kind="number">{formatSteps(steps)}</WText>
          <WText kind="unit">steps</WText>
        </Reveal>
        {times >= 1.1 ? (
          <Reveal play={play} delay={BEAT * 7}>
            <WText kind="muted" style={styles.centerText}>
              {times.toFixed(1)}× your daily goal
            </WText>
          </Reveal>
        ) : null}
      </Page>
      <Confetti width={width} height={height} play={play} />
    </View>
  );
}

// ---------- 5. Your weekday ----------

const BAR_HEIGHT = 180;

/** The average for each weekday as bars growing in turn, the best one in full colour. */
export function WeekdayPage({ w, play }: PageProps) {
  const top = w.topWeekday!;
  const max = Math.max(...w.weekdays, 1);
  const average = useCountUp(play ? w.weekdays[top]! : 0, 1000, BEAT * 5);
  return (
    <Page>
      <Reveal play={play} style={styles.center}>
        <WText kind="muted">You&apos;re a</WText>
        <WText kind="headline">{WEEKDAYS[top]}</WText>
        <WText kind="muted">walker</WText>
      </Reveal>
      <View style={styles.bars}>
        {w.weekdays.map((value, i) => (
          <Bar key={i} index={i} fraction={value / max} label={WEEKDAYS[i]!.slice(0, 1)} top={i === top} play={play} />
        ))}
      </View>
      <Reveal play={play} delay={BEAT * 5}>
        <WText kind="body" style={styles.centerText}>
          {formatSteps(average)} steps on an average {WEEKDAYS[top]}
        </WText>
      </Reveal>
    </Page>
  );
}

function Bar({ index, fraction, label, top, play }: { index: number; fraction: number; label: string; top: boolean; play: boolean }) {
  const theme = useAppTheme();
  const grow = useSharedValue(0);
  useEffect(() => {
    if (!play) return;
    grow.set(0);
    grow.set(withDelay(BEAT * 2 + index * 60, withSpring(fraction, motion.smooth)));
  }, [play, index, fraction, grow]);
  const style = useAnimatedStyle(() => ({ height: Math.max(4, grow.value * BAR_HEIGHT) }));
  return (
    <View style={styles.barColumn}>
      <View style={styles.barTrack}>
        <Animated.View
          style={[styles.bar, { backgroundColor: top ? theme.colors.primary : withAlpha(theme.colors.primary, 0.3) }, style]}
        />
      </View>
      <WText kind="label" style={top ? { color: theme.colors.primary } : { opacity: 0.75 }}>
        {label}
      </WText>
    </View>
  );
}

// ---------- 6. Goal days ----------

/** Days the goal was beaten, as a ring filling to their share of the year, and the biggest win. */
export function GoalPage({ w, play }: PageProps) {
  const theme = useAppTheme();
  const count = useCountUp(play ? w.goalDays : 0, 1100, BEAT * 2);
  const share = w.days.length ? w.goalDays / w.days.length : 0;
  return (
    <Page>
      <Reveal play={play} style={styles.center}>
        <WText kind="title" style={styles.centerText}>
          You beat your goal
        </WText>
        <WText kind="muted">of {formatSteps(w.goal)} steps</WText>
      </Reveal>
      <Reveal play={play} delay={BEAT} style={styles.center}>
        <ProgressRing
          progress={play ? share : 0}
          size={210}
          color={theme.colors.primary}
          overflowColor={theme.colors.accent}
          trackColor={ringTrack(theme)}>
          <View style={styles.ringInside}>
            <WText kind="number">{count}</WText>
            <WText kind="unit">{w.goalDays === 1 ? 'time' : 'times'}</WText>
          </View>
        </ProgressRing>
      </Reveal>
      <Reveal play={play} delay={BEAT * 6}>
        <WText kind="body" style={styles.centerText}>
          {w.goalDays
            ? `That's ${Math.round(share * 100)}% of your days.`
            : "Not this year. Next year, maybe?"}
        </WText>
      </Reveal>
      {w.bestMargin && w.bestMargin.over > 0 ? (
        <Reveal play={play} delay={BEAT * 7}>
          <WText kind="muted" style={styles.centerText}>
            Your biggest win: {formatSteps(w.bestMargin.over)} over, on {monthDay(w.bestMargin.day)}
          </WText>
        </Reveal>
      ) : null}
    </Page>
  );
}

// ---------- 7. Your rival ----------

/** The unmask, in milliseconds: nothing else on the rival page comes in until it's done. */
const UNMASK_MS = UNMASK_SECONDS * 1000;

/** Who you finished right next to most often, side by side, and who came out ahead more. */
export function RivalPage({ w, play, width }: PageProps) {
  const theme = useAppTheme();
  const costume = useWrappedCostume();
  const reduceMotion = useReducedMotion();
  const rival = w.rival!;
  const mine = useMyLook(w);
  const theirLook = useMemo(() => normalizeLook(rival.look, rival.userId), [rival.look, rival.userId]);
  const theirSeed = (hashString(rival.userId) % 1000) / 1000;
  // The rival takes the mask off first; everything else comes in after.
  const lead = reduceMotion ? 0 : UNMASK_MS + 200;
  const together = useCountUp(play ? rival.together : 0, 1100, lead + BEAT * 5);
  const theirs = rival.together - rival.ahead;
  // A face-off: each canvas is the page's full inner width (the character about half that tall),
  // and the two overlap by half, so their powers fire across at each other.
  const stage = width - 48;

  const split = useSharedValue(0.5);
  useEffect(() => {
    if (!play) return;
    split.set(0.5);
    split.set(withDelay(lead + BEAT * 8, withSpring(rival.ahead / rival.together, motion.smooth)));
  }, [play, lead, rival.ahead, rival.together, split]);
  const mineBar = useAnimatedStyle(() => ({ flex: split.value }));
  const theirBar = useAnimatedStyle(() => ({ flex: 1 - split.value }));

  return (
    <Page>
      <Reveal play={play} delay={lead} style={styles.center}>
        <WText kind="eyebrow" style={styles.centerText}>
          Your rival
        </WText>
      </Reveal>
      <Stamp play={play} delay={lead + BEAT}>
        <WText kind="headline" numberOfLines={1} adjustsFontSizeToFit style={styles.centerText}>
          {rival.name}
        </WText>
      </Stamp>
      <View style={styles.duo}>
        <Reveal play={play} delay={lead + BEAT * 3} style={[styles.center, styles.front, { width: stage / 2 }]}>
          <View style={[styles.duoStage, { width: stage }]}>
            <CharacterCanvas
              look={mine.look}
              seed={mine.seed}
              width={stage}
              motion={costume ? powerFor(costume) : 'cheer'}
              animate={play}
              costume={costume}
            />
          </View>
          <WText kind="label" style={{ color: theme.colors.primary }}>
            You
          </WText>
        </Reveal>
        <View style={[styles.center, { width: stage / 2 }]}>
          {/* The rival is always in the Mr Doom suit, turned round to face you. */}
          <View style={[styles.duoStage, styles.mirror, { width: stage }]}>
            <RivalUnmasking look={theirLook} seed={theirSeed} width={stage} play={play} />
          </View>
          <Reveal play={play} delay={lead + BEAT * 2} rise={0}>
            <WText kind="label" numberOfLines={1} style={[styles.duoName, { maxWidth: stage / 2 }]}>
              {rival.name}
            </WText>
          </Reveal>
        </View>
      </View>
      <Reveal play={play} delay={lead + BEAT * 5} style={styles.center}>
        <WText kind="number">{together}</WText>
        <WText kind="muted" style={styles.centerText}>
          days you finished side by side
        </WText>
      </Reveal>
      <Reveal play={play} delay={lead + BEAT * 7} style={styles.splitBlock}>
        <View style={styles.split}>
          <Animated.View style={[styles.splitPart, { backgroundColor: theme.colors.primary }, mineBar]} />
          <Animated.View style={[styles.splitPart, { backgroundColor: theme.colors.outlineVariant }, theirBar]} />
        </View>
        <View style={styles.splitLabels}>
          <WText kind="muted" style={styles.splitMine}>
            You ahead {rival.ahead}
          </WText>
          <WText kind="muted" style={styles.splitTheirs}>
            {rival.name} ahead {theirs}
          </WText>
        </View>
      </Reveal>
    </Page>
  );
}

/**
 * The rival in the Mr Doom suit: masked until the page plays, then taking the iron mask off (the
 * unmask, on its own clock from the start) and going straight into the suit's power move, which
 * starts from where the unmask ends. With reduced motion they're simply unmasked and still.
 */
function RivalUnmasking({ look, seed, width, play }: { look: CharacterLook; seed: number; width: number; play: boolean }) {
  const reduceMotion = useReducedMotion();
  const scene = useSceneClock(play, 30);
  const start = useSharedValue(0);
  const [off, setOff] = useState(false);
  const unmasked = off || reduceMotion;
  useEffect(() => {
    if (!play || reduceMotion) return;
    // From the top each time the page plays; leaving it puts the mask back on for next time.
    start.set(scene.get());
    const id = setTimeout(() => setOff(true), UNMASK_MS);
    return () => {
      clearTimeout(id);
      // Masked again while it waits off screen.
      start.set(scene.get());
      setOff(false);
    };
  }, [play, reduceMotion, scene, start]);
  const clock = useDerivedValue(
    () => Math.max(0, scene.get() - start.get() - (off ? UNMASK_SECONDS : 0)),
    [off]
  );
  return (
    <CharacterCanvas
      look={look}
      seed={seed}
      width={width}
      motion={unmasked ? powerFor('ironmask') : 'unmask'}
      clock={clock}
      fps={30}
      costume="ironmask"
    />
  );
}
// ---------- Your medals ----------

const MEDAL_KINDS = [
  { key: 'gold', label: 'gold' },
  { key: 'silver', label: 'silver' },
  { key: 'bronze', label: 'bronze' },
] as const;

/** Gold, silver and bronze from their groups' boards, each count rolling up in turn. */
export function MedalsPage({ w, play }: PageProps) {
  const costume = useWrappedCostume();
  const { look, seed } = useMyLook(w);
  const m = w.medals!;
  const total = m.gold + m.silver + m.bronze;
  return (
    <Page>
      <Reveal play={play} style={styles.center}>
        <CharacterCanvas look={look} seed={seed} width={180} motion="flex" medal={0} animate={play} costume={costume} />
        <WText kind="title" style={styles.centerText}>
          Your medals
        </WText>
        <WText kind="muted" style={styles.centerText}>
          from your groups this year
        </WText>
      </Reveal>
      <View style={styles.medals}>
        {MEDAL_KINDS.map((k, place) => (
          <Reveal key={k.key} play={play} delay={BEAT * (2 + place)} style={[styles.center, styles.medal]}>
            <MedalCount count={m[k.key]} play={play} delay={BEAT * (2 + place)} place={place} label={k.label} />
          </Reveal>
        ))}
      </View>
      <Reveal play={play} delay={BEAT * 6}>
        <WText kind="body" style={styles.centerText}>
          {m.gold
            ? `${total} in all, and you came first ${m.gold === 1 ? 'once' : `${m.gold} times`}.`
            : `${total} in all. Gold next year?`}
        </WText>
      </Reveal>
    </Page>
  );
}

function MedalCount({ count, play, delay, place, label }: { count: number; play: boolean; delay: number; place: number; label: string }) {
  const shown = useCountUp(play ? count : 0, 900, delay);
  return (
    <View style={[styles.center, { opacity: count ? 1 : 0.45 }]} accessible accessibilityLabel={`${count} ${label}`}>
      <MedalIcon place={place} size={52} />
      <WText kind="number">{shown}</WText>
      <WText kind="unit">{label}</WText>
    </View>
  );
}

// ---------- Your rival, coming ----------

/**
 * The build-up to the rival: the page goes quiet, Doom rises out of the dark until its eyes catch,
 * and the lines come one at a time, ending on "Face them" over the Next button. No name yet:
 * that's the next page.
 */
export function DoomPage({ w, play, width, height }: PageProps) {
  const together = w.rival!.together;
  const figure = Math.round(Math.min(width - 24, height * 0.48));
  const lines = [
    "You weren't alone out there.",
    `On ${together} ${together === 1 ? 'day' : 'days'}, someone finished right beside you.`,
    'They know your pace. They know your days.',
  ];
  return (
    <Page>
      <Reveal play={play} style={styles.center}>
        <WText kind="eyebrow" style={styles.centerText}>
          Something has been watching
        </WText>
      </Reveal>
      <View style={[styles.center, styles.doom]}>
        <DoomFigure size={figure} play={play} delay={BEAT * 2} />
      </View>
      <View style={styles.doomLines}>
        {lines.map((line, i) => (
          <Reveal key={line} play={play} delay={DOOM_EYES_MS + BEAT * (4 + i * 5)} rise={8}>
            <WText kind={i === lines.length - 1 ? 'strong' : 'body'} style={styles.centerText}>
              {line}
            </WText>
          </Reveal>
        ))}
      </View>
      <Reveal play={play} delay={DOOM_EYES_MS + BEAT * 20}>
        <WText kind="headline" style={styles.centerText}>
          Face them
        </WText>
      </Reveal>
    </Page>
  );
}

// ---------- A dot a day ----------

/** Every day as a dot, a row a month: bigger and brighter the closer it came to the goal. */
export function DaysPage({ w, play, width }: PageProps) {
  const theme = useAppTheme();
  const walked = useCountUp(play ? w.daysWalked : 0, 1000, BEAT);
  const map = useMemo(() => dayMap(w), [w]);
  const streak = map.streak;
  return (
    <Page>
      <Reveal play={play} style={styles.center}>
        <WText kind="title" style={styles.centerText}>
          A dot a day
        </WText>
      </Reveal>
      <Reveal play={play} delay={BEAT} style={styles.center}>
        <WText kind="number">{walked}</WText>
        <WText kind="muted" style={styles.centerText}>
          days out of {w.days.length}
          {w.joinedThisYear ? ' since you joined' : ''}
        </WText>
      </Reveal>
      <Reveal play={play} delay={BEAT * 2}>
        <DotMap
          map={map}
          width={width - 48}
          goal={w.goal}
          play={play}
          delay={BEAT * 3}
          colors={{ on: theme.colors.primary, off: theme.colors.outlineVariant, streak: theme.colors.accent }}
        />
      </Reveal>
      <Reveal play={play} delay={BEAT * 3 + DOT_SWEEP_MS}>
        <WText kind="body" style={styles.centerText}>
          {streak && streak.length >= 2
            ? `Your longest run: ${streak.length} days in a row at your goal, from ${monthDay(streak.from)}.`
            : 'The bigger the dot, the closer you came to your goal.'}
        </WText>
      </Reveal>
    </Page>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 16, gap: 20 },
  center: { alignItems: 'center', gap: 2 },
  centerText: { textAlign: 'center' },
  medals: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  medal: { flex: 1, maxWidth: 110 },
  rows: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  // Both sides shrink and wrap, so a long level or label never runs off the edge.
  rowValue: { flexShrink: 1 },
  rowLabel: { flexShrink: 1, textAlign: 'right' },
  bars: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 8 },
  barColumn: { flex: 1, alignItems: 'center', gap: 8 },
  barTrack: { height: BAR_HEIGHT, width: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 10 },
  ringInside: { alignItems: 'center' },
  duo: { flexDirection: 'row', justifyContent: 'center' },
  duoName: { textAlign: 'center' },
  // Your side draws over the rival's where the two overlap.
  front: { zIndex: 1 },
  // Centred on its half of the row, spilling over the middle into the other half.
  duoStage: { alignItems: 'center', marginHorizontal: '-50%' },
  mirror: { transform: [{ scaleX: -1 }] },
  splitBlock: { gap: 8 },
  split: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', gap: 3 },
  splitPart: { borderRadius: 7 },
  splitLabels: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  splitMine: { flexShrink: 0 },
  splitTheirs: { flexShrink: 1, textAlign: 'right' },
  // Doom's shoulders fade out low in its canvas: pull the lines up under it.
  doom: { marginVertical: -12, marginBottom: -48 },
  doomLines: { gap: 10 },
});
