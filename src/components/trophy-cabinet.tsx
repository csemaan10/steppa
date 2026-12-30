import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type ViewToken } from 'react-native';
import { ActivityIndicator, Icon, Text } from 'react-native-paper';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CharacterCanvas } from '@/components/character/character-canvas';
import { CAT_X, DOG_X, HORSE_X } from '@/components/character/rig';
import { getGroupMedals, type LeaderboardRow } from '@/lib/api';
import { DOGS, hashString, isSmallPet, normalizeLook, type CharacterLook, type Pet } from '@/lib/character';
import { countMedals, periodLabel, periodsFor, type MedalCount, type MedalDay, type MedalScope } from '@/lib/medal-periods';
import { useAppTheme } from '@/theme';
import { enter, layoutMove, leave } from '@/theme/motion';
import { glass, glassCard } from '@/theme/surfaces';
import { SwapText } from '@/ui/motion/swap-text';
import { FilterChip } from '@/ui/primitives/filter-chip';
import { PressableScale } from '@/ui/primitives/pressable-scale';
import { TapCard } from '@/ui/surfaces/tap-card';

/** Stage width for cabinet characters: twice the podium's, so only a few shelves fit on screen. */
const STAGE_WIDTH = 176;
/** Points per rig unit: the stage shows the rig's 120-unit-wide scene, from x = -30. */
const STAGE_SCALE = STAGE_WIDTH / 120;

/**
 * The shelf's span in rig units: under the character, stretched to reach every pet standing on
 * the stage (half-widths include each pet's shadow).
 */
function shelfSpan(look: CharacterLook): { left: number; right: number } {
  const cats = look.pets.filter(isSmallPet).length;
  let left = -18;
  let right = 78;
  if (cats > 0) left = Math.min(left, CAT_X[cats - 1]! - 7);
  if (look.pets.some((p) => (DOGS as readonly Pet[]).includes(p))) right = Math.max(right, DOG_X + 7.5);
  if (look.pets.includes('horse')) right = Math.max(right, HORSE_X + 12);
  return { left, right };
}
/**
 * Each character redraws its whole scene per frame on the UI thread; at the podium's 30 fps several
 * fit on screen without taking frames from scrolling.
 */
const CABINET_FPS = 30;
/** After a drag ends, how long to wait for a fling before the characters move again. */
const SETTLE_MS = 120;

/** A row counts as on screen once a fifth of it shows. */
const VIEWABILITY = { itemVisiblePercentThreshold: 20 };

const MEDALS = [
  { key: 'gold', color: '#E3B341', label: 'gold' },
  { key: 'silver', color: '#A8B0B8', label: 'silver' },
  { key: 'bronze', color: '#C3834C', label: 'bronze' },
] as const;

type Count = MedalCount;
/**
 * Each group's medals once loaded, kept for the session so reopening the cabinet shows them at once
 * (null: the server can't give them, before migration 032).
 */
const medalCache = new Map<string, MedalDay[] | null>();
/** Loads under way, so the group screen's early fetch and the cabinet's share one request. */
const medalLoads = new Map<string, Promise<MedalDay[] | null>>();

/**
 * Fetches a group's medals and keeps them, joining a load already under way. The group screen
 * starts it as soon as the board is in, so they're usually ready before the cabinet is opened.
 */
export function loadGroupMedals(groupId: string): Promise<MedalDay[] | null> {
  let load = medalLoads.get(groupId);
  if (!load) {
    load = getGroupMedals(groupId)
      .then((list) => {
        medalCache.set(groupId, list);
        return list;
      })
      .finally(() => medalLoads.delete(groupId));
    medalLoads.set(groupId, load);
  }
  return load;
}

const SCOPES: { value: MedalScope; label: string }[] = [
  { value: 'all', label: 'All time' },
  { value: 'year', label: 'Year' },
  { value: 'month', label: 'Month' },
  { value: 'week', label: 'Week' },
];

type Props = {
  groupId: string;
  rows: LeaderboardRow[];
  userId: string;
  onPressUser: (userId: string) => void;
  /** False pauses every character (the tab is hidden but kept alive). */
  active?: boolean;
};

/**
 * The group's trophy cabinet: every member's character beside the medals they've won here
 * (a medal is a top-3 finish on a completed day): all time, or over a year, month or week picked
 * with the pills above and stepped through with the arrows. Most golds first, then silvers, then
 * bronzes.
 */
export function TrophyCabinet({ groupId, rows, userId, onPressUser, active = true }: Props) {
  const insets = useSafeAreaInsets();

  // Every medal with its day, refreshed each time the cabinet comes into view. Null when the server
  // can't give them (before migration 032): then the rows' own counts, and no filters.
  const [medals, setMedals] = useState<MedalDay[] | null | undefined>(() => medalCache.get(groupId));
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    loadGroupMedals(groupId).then(
      (list) => {
        if (!cancelled) setMedals(list);
      },
      () => {}
    );
    return () => {
      cancelled = true;
    };
  }, [groupId, active]);

  // The scope picked, and which of its periods (newest first; 0 is the current one).
  const [scope, setScope] = useState<MedalScope>('all');
  const [index, setIndex] = useState(0);
  const periods = useMemo(() => (medals && scope !== 'all' ? periodsFor(scope, medals) : []), [medals, scope]);
  const period = periods[Math.min(index, periods.length - 1)] ?? null;
  const label = scope === 'all' || !period ? '' : periodLabel(scope, period);
  // How the period reads after "No medals" and in each shelf's spoken label.
  const when = !label ? '' : /^(This|Last) week$/.test(label) ? ` ${label.toLowerCase()}` : ` in ${label}`;
  const choose = useCallback((next: MedalScope) => {
    setScope(next);
    setIndex(0);
  }, []);

  // Each member's medals for what's picked; none until they're in.
  const counts = useMemo(() => {
    if (medals === undefined) return new Map<string, Count>();
    if (medals === null) return new Map<string, Count>(rows.map((r) => [r.user_id, r]));
    const tally = countMedals(medals, scope, period);
    const none: Count = { gold: 0, silver: 0, bronze: 0 };
    return new Map(rows.map((r) => [r.user_id, tally.get(r.user_id) ?? none]));
  }, [rows, medals, scope, period]);
  const sorted = useMemo(() => {
    const none: Count = { gold: 0, silver: 0, bronze: 0 };
    return [...rows].sort((a, b) => {
      const x = counts.get(a.user_id) ?? none;
      const y = counts.get(b.user_id) ?? none;
      return y.gold - x.gold || y.silver - x.silver || y.bronze - x.bronze || a.display_name.localeCompare(b.display_name);
    });
  }, [rows, counts]);

  // Only characters on screen animate; the rest hold still until scrolled back into view.
  const [visible, setVisible] = useState<Set<string>>(() => new Set());
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken<LeaderboardRow>[] }) => {
    setVisible(new Set(viewableItems.map((v) => v.item.user_id)));
  }, []);

  // Characters hold still while the list moves, so scrolling gets the frames to itself; they pick
  // up again once it settles. A fling starts right after the drag ends, so that waits a moment.
  const [scrolling, setScrolling] = useState(false);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moving = useCallback(() => {
    if (settle.current) clearTimeout(settle.current);
    settle.current = null;
    setScrolling(true);
  }, []);
  const stopped = useCallback(() => setScrolling(false), []);
  const dragEnded = useCallback(() => {
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(stopped, SETTLE_MS);
  }, [stopped]);
  const animating = active && !scrolling;

  return (
    <Animated.FlatList
      // The shelves wait for the medals, so they arrive once, already in order.
      data={medals === undefined ? [] : sorted}
      ListEmptyComponent={medals === undefined ? <ActivityIndicator style={styles.loading} /> : null}
      // A new filter re-sorts the shelves: each slides to its new place rather than jumping there.
      itemLayoutAnimation={layoutMove}
      onScrollBeginDrag={moving}
      onScrollEndDrag={dragEnded}
      onMomentumScrollBegin={moving}
      onMomentumScrollEnd={stopped}
      keyExtractor={(r) => r.user_id}
      onViewableItemsChanged={onViewableItemsChanged}
      viewabilityConfig={VIEWABILITY}
      extraData={animating ? visible : null}
      // Each row is a live scene: keep only a little beyond the screen mounted.
      initialNumToRender={4}
      maxToRenderPerBatch={2}
      windowSize={3}
      removeClippedSubviews
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}
      ListHeaderComponent={
        medals ? (
          <CabinetFilter
            scope={scope}
            onScope={choose}
            label={label}
            canOlder={index < periods.length - 1}
            canNewer={index > 0}
            onStep={(by) => setIndex((i) => Math.max(0, Math.min(periods.length - 1, i + by)))}
          />
        ) : null
      }
      renderItem={({ item }) => {
        const count = counts.get(item.user_id);
        return (
          <Shelf
            row={item}
            isMe={item.user_id === userId}
            animate={animating && visible.has(item.user_id)}
            gold={count?.gold}
            silver={count?.silver}
            bronze={count?.bronze}
            when={when}
            onPressUser={onPressUser}
          />
        );
      }}
    />
  );
}

/**
 * The cabinet's filters: a pill per scope, and under a year, month or week, arrows to step back
 * through its periods that have medals (and forward again to the current one). Arrows rather than a
 * sideways row of pills, which would fight the swipe between the group's pages.
 */
function CabinetFilter({
  scope,
  onScope,
  label,
  canOlder,
  canNewer,
  onStep,
}: {
  scope: MedalScope;
  onScope: (scope: MedalScope) => void;
  label: string;
  canOlder: boolean;
  canNewer: boolean;
  /** -1 newer, +1 older. */
  onStep: (by: number) => void;
}) {
  const theme = useAppTheme();
  const reduceMotion = useReducedMotion();
  return (
    <View style={styles.filter}>
      <View style={styles.scopes}>
        {SCOPES.map((s) => (
          <FilterChip key={s.value} label={s.label} selected={scope === s.value} onPress={() => onScope(s.value)} />
        ))}
      </View>
      {/* Rises in under the pills when a year, month or week is picked, and fades away for all time. */}
      {scope !== 'all' ? (
        <Animated.View entering={enter(0, reduceMotion)} exiting={leave(reduceMotion)}>
          <View style={[glass(theme, 'small'), styles.stepper]}>
            <StepArrow icon="chevron-left" enabled={canOlder} onPress={() => onStep(1)} label="Earlier" />
            <SwapText
              variant="titleSmall"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={styles.periodText}
              containerStyle={styles.period}>
              {label}
            </SwapText>
            <StepArrow icon="chevron-right" enabled={canNewer} onPress={() => onStep(-1)} label="Later" />
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

function StepArrow({ icon, enabled, onPress, label }: { icon: string; enabled: boolean; onPress: () => void; label: string }) {
  const theme = useAppTheme();
  return (
    <PressableScale
      onPress={onPress}
      disabled={!enabled}
      pressedScale={0.9}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      style={[styles.arrow, !enabled && styles.arrowOff]}>
      <Icon source={icon} size={22} color={theme.colors.onSurface} />
    </PressableScale>
  );
}

type ShelfProps = {
  row: LeaderboardRow;
  isMe: boolean;
  animate: boolean;
  /** The medals for what's picked; undefined while they load. */
  gold?: number;
  silver?: number;
  bronze?: number;
  /** The period picked, as it reads after "No medals" (" in December", " this week"); empty for all time. */
  when: string;
  onPressUser: (userId: string) => void;
};

/** Memoised so a row only re-renders when its own data or on-screen state changes. */
const Shelf = memo(function Shelf({ row, isMe, animate, gold, silver, bronze, when, onPressUser }: ShelfProps) {
  const theme = useAppTheme();
  const look = useMemo(() => normalizeLook(row.podium_character, row.user_id), [row.podium_character, row.user_id]);
  const seed = (hashString(row.user_id) % 1000) / 1000;
  const loaded = gold !== undefined;
  const medals: Count = { gold: gold ?? 0, silver: silver ?? 0, bronze: bronze ?? 0 };
  const total = medals.gold + medals.silver + medals.bronze;
  const span = shelfSpan(look);
  // A second small pet (cat, bunny, hamster) sits at the stage's far left, so only trim that side when there isn't one.
  const twoCats = look.pets.filter(isSmallPet).length > 1;

  return (
    // Dips on touch-down, like the other cards that open something.
    <TapCard
      mode="contained"
      // Yours is picked out by a primary rim; a solid fill would stop it reading as glass.
      style={[glassCard(theme), isMe && { borderColor: theme.colors.primary }]}
      onPress={() => onPressUser(row.user_id)}
      accessibilityLabel={`${row.display_name}${when}: ${medals.gold} gold, ${medals.silver} silver, ${medals.bronze} bronze`}>
      <View style={styles.row}>
        <View style={[styles.character, twoCats && styles.characterWide]}>
          <CharacterCanvas look={look} seed={seed} width={STAGE_WIDTH} animate={animate} fps={CABINET_FPS} />
          {/* A shelf for the character to stand on. */}
          <View
            style={[
              styles.shelf,
              {
                backgroundColor: theme.colors.outlineVariant,
                marginLeft: (span.left + 30) * STAGE_SCALE,
                width: (span.right - span.left) * STAGE_SCALE,
              },
            ]}
          />
        </View>
        <View style={styles.details}>
          <Text variant="titleSmall" numberOfLines={1}>
            {isMe ? 'You' : row.display_name}
          </Text>
          {!loaded ? null : total > 0 ? (
            <View style={styles.medals}>
              {MEDALS.map((m) => (
                <View key={m.key} style={styles.medal}>
                  <View style={[styles.disc, { backgroundColor: m.color }]} />
                  {/* Crossfades to the new count when the filter changes. */}
                  <SwapText variant="titleMedium" style={styles.count}>
                    {String(medals[m.key])}
                  </SwapText>
                  <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                    {m.label}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {when ? `No medals${when}` : 'No medals yet'}
            </Text>
          )}
        </View>
      </View>
    </TapCard>
  );
});

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, gap: 10 },
  filter: { gap: 10, marginBottom: 2 },
  scopes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stepper: { flexDirection: 'row', alignItems: 'center', minHeight: 40, borderRadius: 20, paddingHorizontal: 6 },
  // The growing goes on SwapText's box: on its text, inside that box, it collapsed it to nothing.
  period: { flex: 1 },
  periodText: { textAlign: 'center', fontWeight: '700' },
  loading: { marginTop: 48 },
  arrow: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  arrowOff: { opacity: 0.3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 12, paddingVertical: 14 },
  // Pulled left over the stage's empty edge, which only a second cat uses.
  character: { alignItems: 'center', marginLeft: -12 },
  characterWide: { marginLeft: 0 },
  shelf: { alignSelf: 'flex-start', height: 4, borderRadius: 2, marginTop: -3 },
  details: { flex: 1, gap: 10 },
  medals: { gap: 6 },
  medal: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  disc: { width: 16, height: 16, borderRadius: 8 },
  count: { fontVariant: ['tabular-nums'], fontWeight: '700' },
});
