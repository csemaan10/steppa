import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, useWindowDimensions, type AccessibilityActionEvent } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  interpolateColor,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { CharacterCanvas } from '@/components/character/character-canvas';
import { powerFor } from '@/components/character/rig';
import { SuitUp } from '@/components/character/suit-up';
import type { CharacterLook } from '@/lib/character';
import { COSTUME_INFO, COSTUMES, type CostumeKey } from '@/lib/costumes';
import { useAppTheme } from '@/theme';
import { SwapText } from '@/ui/motion/swap-text';
import { PressableScale } from '@/ui/primitives/pressable-scale';
import { GlassAction } from '@/ui/surfaces/glass-action';

/** How small and faint the costumes either side of the middle one stand. */
const SIDE_SCALE = 0.68;
const SIDE_OPACITY = 0.4;
/** Still characters drawn either side of where the carousel is; further ones are left empty. */
const DRAWN_AROUND = 2;
const SIDES = 20;

type Props = {
  look: CharacterLook;
  seed: number;
  costume: CostumeKey;
  onChange: (costume: CostumeKey) => void;
  /**
   * Width of each character's canvas (its height is half, and the character is as tall as that).
   * Wider than the screen is fine: the power effects just run off its edges.
   */
  stage: number;
};

/**
 * Hero costumes in a carousel, one at a time: the one in the middle suits up and shows off its
 * power when the carousel settles on it; the ones peeking in either side stand still, smaller and
 * dimmed, and scroll over when tapped. Its name and blurb, dots and previous/next buttons sit under it.
 */
export function CostumeCarousel({ look, seed, costume, onChange, stage }: Props) {
  const theme = useAppTheme();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  // One page per costume, narrower than the screen so the neighbours peek in.
  const item = Math.round(Math.min(width * 0.42, stage * 0.45));
  const pad = (width - item) / 2;
  const index = COSTUMES.indexOf(costume);
  // The settled page, ahead of the next render when the carousel itself changes it.
  const indexRef = useRef(index);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  const scroll = useAnimatedRef<Animated.ScrollView>();
  const x = useSharedValue(index * item);
  // Which page the carousel is nearest, while it moves: only those around it draw a character.
  const [near, setNear] = useState(index);
  // Bumped to play the suit-up again when the middle one is tapped.
  const [replay, setReplay] = useState(0);

  const select = useCallback(
    (i: number, from: 'scroll' | 'button' | 'adjust') => {
      const next = Math.max(0, Math.min(COSTUMES.length - 1, i));
      if (next === indexRef.current) return;
      indexRef.current = next;
      const c = COSTUMES[next]!;
      onChange(c);
      // VoiceOver reads an adjustable's new value itself.
      if (!(from === 'adjust' && Platform.OS === 'ios')) {
        AccessibilityInfo.announceForAccessibility(
          `${COSTUME_INFO[c].name}, ${next + 1} of ${COSTUMES.length}. ${COSTUME_INFO[c].blurb}`
        );
      }
    },
    [onChange]
  );

  const goTo = useCallback(
    (i: number, from: 'button' | 'adjust') => {
      const next = Math.max(0, Math.min(COSTUMES.length - 1, i));
      scroll.current?.scrollTo({ x: next * item, animated: !reduceMotion });
      select(next, from);
    },
    [item, reduceMotion, scroll, select]
  );

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      x.set(e.contentOffset.x);
    },
    // Let go right on a page with nothing to carry it on: that's where it settles.
    onEndDrag: (e) => {
      const i = Math.round(e.contentOffset.x / item);
      if (Math.abs(e.contentOffset.x - i * item) < 1) scheduleOnRN(select, i, 'scroll');
    },
    onMomentumEnd: (e) => {
      scheduleOnRN(select, Math.round(e.contentOffset.x / item), 'scroll');
    },
  });

  useAnimatedReaction(
    () => Math.round(x.get() / item),
    (now, before) => {
      if (now !== before) scheduleOnRN(setNear, now);
    },
    [item]
  );

  // Keep the selected one centred if the page width changes (rotation, folding).
  useEffect(() => {
    scroll.current?.scrollTo({ x: indexRef.current * item, animated: false });
  }, [item, scroll]);

  const onAccessibilityAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'increment') goTo(index + 1, 'adjust');
    if (e.nativeEvent.actionName === 'decrement') goTo(index - 1, 'adjust');
  };

  const info = COSTUME_INFO[costume];
  return (
    <View style={styles.wrap}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Costume"
        accessibilityValue={{ text: `${info.name}, ${index + 1} of ${COSTUMES.length}` }}
        accessibilityHint="Swipe up or down to change"
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={onAccessibilityAction}>
        <Animated.ScrollView
          ref={scroll}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={item}
          decelerationRate="fast"
          disableIntervalMomentum
          contentOffset={{ x: index * item, y: 0 }}
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={{ paddingHorizontal: pad }}>
          {COSTUMES.map((c, i) => (
            <Page
              key={c}
              i={i}
              x={x}
              item={item}
              stage={stage}
              on={i === index}
              drawn={Math.abs(i - near) <= DRAWN_AROUND || i === index}
              onPress={() => (i === index ? setReplay((n) => n + 1) : goTo(i, 'button'))}>
              {i === index ? (
                // Landing on it plays the change from their own clothes, then the costume's power move.
                <SuitUp
                  key={`${c}-${replay}`}
                  look={look}
                  seed={seed}
                  width={stage}
                  costume={c}
                  motion="cheer"
                  power={powerFor(c)}
                  fps={30}
                />
              ) : (
                <CharacterCanvas look={look} seed={seed} width={stage} costume={c} animate={false} />
              )}
            </Page>
          ))}
        </Animated.ScrollView>
      </View>

      <View style={styles.text}>
        <SwapText variant="headlineSmall" containerStyle={styles.line} style={[styles.name, { color: theme.colors.onSurface }]}>
          {info.name}
        </SwapText>
        <SwapText variant="bodyLarge" containerStyle={styles.line} style={[styles.center, { color: theme.colors.onSurfaceVariant }]}>
          {info.blurb}
        </SwapText>
      </View>

      <View style={styles.nav}>
        <GlassAction
          icon="chevron-left"
          onPress={() => goTo(index - 1, 'button')}
          disabled={index === 0}
          accessibilityLabel="Previous costume"
        />
        <View style={styles.dots} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {COSTUMES.map((c, i) => (
            <Dot key={c} i={i} x={x} item={item} />
          ))}
        </View>
        <GlassAction
          icon="chevron-right"
          onPress={() => goTo(index + 1, 'button')}
          disabled={index === COSTUMES.length - 1}
          accessibilityLabel="Next costume"
        />
      </View>
    </View>
  );
}

/** How many pages page `i` is from the middle, 0 when it's centred. */
function distance(x: SharedValue<number>, i: number, item: number): number {
  'worklet';
  return Math.min(Math.abs(x.get() / item - i), 1);
}

function Page({
  i,
  x,
  item,
  stage,
  on,
  drawn,
  onPress,
  children,
}: {
  i: number;
  x: SharedValue<number>;
  item: number;
  stage: number;
  on: boolean;
  drawn: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  const height = stage / 2;
  const animated = useAnimatedStyle(() => {
    const d = distance(x, i, item);
    return {
      opacity: interpolate(d, [0, 1], [1, SIDE_OPACITY], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(d, [0, 1], [1, SIDE_SCALE], Extrapolation.CLAMP) }],
    };
  });
  return (
    // The middle one draws over its neighbours, so its power effects aren't hidden behind them.
    <Animated.View style={[{ width: item, height, zIndex: on ? 1 : 0 }, styles.page, animated]}>
      <PressableScale onPress={onPress} pressedScale={0.96} style={{ width: item, height }}>
        {/* The canvas is wider than the page, centred on it, with room for the power effects. */}
        <View pointerEvents="none" style={[styles.canvas, { width: stage, height, left: (item - stage) / 2 }]}>
          {drawn ? children : null}
        </View>
      </PressableScale>
    </Animated.View>
  );
}

function Dot({ i, x, item }: { i: number; x: SharedValue<number>; item: number }) {
  const theme = useAppTheme();
  const { primary, outlineVariant } = theme.colors;
  const animated = useAnimatedStyle(() => {
    const d = distance(x, i, item);
    return {
      width: interpolate(d, [0, 1], [18, 6], Extrapolation.CLAMP),
      backgroundColor: interpolateColor(d, [0, 1], [primary, outlineVariant]),
    };
  });
  return <Animated.View style={[styles.dot, animated]} />;
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  // Smaller ones stay standing on the same floor.
  page: { transformOrigin: 'bottom', overflow: 'visible' },
  canvas: { position: 'absolute', top: 0 },
  text: { paddingHorizontal: SIDES, gap: 2, alignItems: 'center' },
  line: { alignSelf: 'stretch' },
  name: { fontWeight: '700', textAlign: 'center' },
  center: { textAlign: 'center' },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, gap: 8 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1, justifyContent: 'center' },
  dot: { height: 6, borderRadius: 3 },
});
