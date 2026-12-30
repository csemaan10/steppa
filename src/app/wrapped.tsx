import { useFonts } from 'expo-font';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState, type ComponentType } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { ActivityIndicator, ThemeProvider } from 'react-native-paper';
import Animated, { FadeIn, useAnimatedRef, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { WrappedIntro } from '@/components/wrapped/intro';
import { DoomsdayOmen } from '@/components/wrapped/omen';
import { RivalGlint } from '@/components/wrapped/rival-glint';
import { SharePage } from '@/components/wrapped/share-card';
import { WrappedThemePicker } from '@/components/wrapped/wrapped-theme-picker';
import {
  readWrappedTheme,
  saveWrappedTheme,
  themeOf,
  WRAPPED_FONTS,
  WRAPPED_THEMES,
  type WrappedTheme,
  type WrappedThemeKey,
} from '@/components/wrapped/themes';
import { WrappedCostumeContext, WrappedThemeContext, WText } from '@/components/wrapped/themes/parts';
import {
  BestDayPage,
  DaysPage,
  DoomPage,
  GoalPage,
  MedalsPage,
  PetPage,
  RivalPage,
  TotalPage,
  lookOf,
  WeekdayPage,
  type PageProps,
} from '@/components/wrapped/wrapped-pages';
import { useLoader } from '@/hooks/use-loader';
import type { CharacterLook } from '@/lib/character';
import { readCostume, saveCostume, type CostumeKey } from '@/lib/costumes';
import { loadWrapped, wrappedYear, type Wrapped } from '@/lib/wrapped';
import { useUserId } from '@/providers/auth-provider';
import { screenBackground, useAppTheme } from '@/theme';

/** Each Wrapped, once worked out, for the rest of the session. */
const cache = new Map<string, Wrapped>();

/** The pages this year has, in order: those with nothing to show are left out. */
function pagesFor(w: Wrapped): { key: string; Page: ComponentType<PageProps> }[] {
  return [
    { key: 'total', Page: TotalPage, show: true },
    { key: 'best', Page: BestDayPage, show: !!w.best },
    { key: 'weekday', Page: WeekdayPage, show: w.topWeekday !== null },
    { key: 'goal', Page: GoalPage, show: true },
    { key: 'days', Page: DaysPage, show: true },
    // The group pages: Doom rising, then the rival unmasked, then medals.
    { key: 'doom', Page: DoomPage, show: !!w.rival },
    { key: 'rival', Page: RivalPage, show: !!w.rival },
    { key: 'medals', Page: MedalsPage, show: !!w.medals },
    { key: 'pet', Page: PetPage, show: !!w.pet },
    { key: 'share', Page: SharePage, show: true },
  ].filter((p) => p.show);
}

/**
 * Steppa Wrapped: the year in a few full-screen pages, swiped through or stepped with Next, in the
 * Showdown look, your character in the hero costume you picked first. Each page plays as it comes on screen, and again
 * when you come back to it. Only the pages beside the one showing are drawn, since several hold
 * live characters, maps and the pet's yard.
 */
export default function WrappedScreen() {
  const app = useAppTheme();
  const userId = useUserId();
  const year = wrappedYear() ?? new Date().getFullYear();
  const key = `${userId}:${year}`;
  const { data } = useLoader(async () => {
    const hit = cache.get(key);
    if (hit) return hit;
    const w = await loadWrapped(userId, year);
    cache.set(key, w);
    return w;
  }, key);
  const w = data ?? cache.get(key);

  const [fontsLoaded, fontError] = useFonts(WRAPPED_FONTS);
  const [choice, setChoice] = useState<WrappedThemeKey | null>(readWrappedTheme);
  const [costume, setCostume] = useState<CostumeKey>(() => readCostume() ?? 'armour');
  const [picking, setPicking] = useState(choice === null);
  // The warning that opens Wrapped each time, before the costumes (or the pages, with one picked).
  const [omen, setOmen] = useState(true);
  // The opening, played each time a suit is picked; it leads into the first page.
  const [intro, setIntro] = useState(false);
  // Where you were, so changing the look mid-way comes back to the same page.
  const [page, setPage] = useState(0);
  const me = useMemo(() => (w ? lookOf(w) : null), [w]);

  if (!fontsLoaded && !fontError) {
    return (
      <View style={[styles.flex, styles.center, screenBackground(app)]}>
        <ActivityIndicator />
      </View>
    );
  }

  if (omen) {
    return (
      <WrappedThemeContext.Provider value={themeOf(choice ?? WRAPPED_THEMES[0]!.key)}>
        <DoomsdayOmen
          year={year}
          action={picking || !choice ? 'Suit up' : 'Begin'}
          onDone={() => setOmen(false)}
          onClose={() => router.back()}
        />
      </WrappedThemeContext.Provider>
    );
  }

  if (picking || !choice) {
    return (
      <WrappedThemePicker
        initial={choice}
        initialCostume={costume}
        me={me}
        onPick={(picked, suit) => {
          if (me) {
            setIntro(true);
            setPage(0);
          }
          saveWrappedTheme(picked);
          saveCostume(suit);
          setChoice(picked);
          setCostume(suit);
          setPicking(false);
        }}
        onClose={() => (choice ? setPicking(false) : router.back())}
      />
    );
  }

  const theme = themeOf(choice);
  return (
    <ThemedWrapped
      theme={theme}
      costume={theme.costumes ? costume : null}
      w={w}
      me={me}
      year={year}
      page={page}
      onPage={setPage}
      onRestyle={() => setPicking(true)}
      intro={intro}
      onIntroDone={() => setIntro(false)}
    />
  );
}

type ThemedProps = {
  theme: WrappedTheme;
  costume: CostumeKey | null;
  w: Wrapped | undefined;
  me: { look: CharacterLook; seed: number } | null;
  year: number;
  page: number;
  onPage: (page: number) => void;
  onRestyle: () => void;
  /** Play the opening over the first page, which waits to play until it's done. */
  intro: boolean;
  onIntroDone: () => void;
};

function ThemedWrapped({ theme, costume, w, me, year, page, onPage, onRestyle, intro, onIntroDone }: ThemedProps) {
  const app = useAppTheme();
  const paper = useMemo(() => theme.paper(app), [theme, app]);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const pages = w && w.total > 0 ? pagesFor(w) : [];
  const [pageHeight, setPageHeight] = useState(0);

  // The pager's position in pages, on the UI thread, for the backdrop's parallax and the progress walker.
  const progress = useSharedValue(page);
  const shown = useSharedValue(page);
  const pager = useAnimatedRef<Animated.ScrollView>();
  const last = pages.length - 1;
  // The page counts as here once it's more than half on screen, so it starts playing mid-swipe.
  const onScroll = useAnimatedScrollHandler((e) => {
    const at = e.contentOffset.x / width;
    progress.set(at);
    const nearest = Math.max(0, Math.min(last, Math.round(at)));
    if (nearest !== shown.get()) {
      shown.set(nearest);
      scheduleOnRN(onPage, nearest);
    }
  });

  function next() {
    if (page >= last) return router.back();
    pager.current?.scrollTo({ x: (page + 1) * width, animated: true });
    onPage(page + 1);
  }

  const { Backdrop, CloseButton, NextButton, PageDot, Progress } = theme;
  // The opening needs your character in a costume (only Showdown has them).
  const opening = intro && me && costume ? { me, costume } : null;
  return (
    <ThemeProvider theme={paper}>
      <WrappedThemeContext.Provider value={theme}>
        <WrappedCostumeContext.Provider value={costume}>
          <StatusBar style={theme.dark ? 'light' : 'dark'} />
          <Animated.View entering={FadeIn.duration(250)} style={styles.flex}>
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              <Backdrop width={width} height={height} progress={progress} pages={Math.max(1, pages.length)} />
              {/* The rival's eyes, still watching from the dark (only the Showdown look has them). */}
              {w?.rival && costume ? <RivalGlint progress={progress} until={pages.findIndex((p) => p.key === 'doom')} /> : null}
            </View>
            <View style={[styles.flex, { paddingTop: insets.top, paddingBottom: insets.bottom + 12 }]}>
              <View style={styles.header}>
                <WText kind="header" numberOfLines={1} style={styles.flex}>
                  Steppa Wrapped {year}
                </WText>
                <CloseButton icon="palette-outline" onPress={onRestyle} accessibilityLabel="Change costume" />
                <CloseButton icon="close" onPress={() => router.back()} accessibilityLabel="Close" />
              </View>

              {!w ? (
                <ActivityIndicator style={styles.flex} color={paper.colors.primary} />
              ) : pages.length === 0 ? (
                <View style={[styles.flex, styles.center]}>
                  <WText kind="body" style={styles.centerText}>
                    Nothing to wrap up yet. Walk a little and come back.
                  </WText>
                </View>
              ) : (
                <Animated.ScrollView
                  ref={pager}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onScroll={onScroll}
                  scrollEventThrottle={16}
                  onLayout={(e) => {
                    setPageHeight(e.nativeEvent.layout.height);
                    // Back from the picker part way through: pick up where you were.
                    if (page > 0) pager.current?.scrollTo({ x: page * width, animated: false });
                  }}
                  style={styles.flex}>
                  {pages.map(({ key: pageKey, Page }, i) => (
                    <View key={pageKey} style={{ width }}>
                      {Math.abs(i - page) <= 1 ? (
                        <Page w={w} play={i === page && !opening} width={width} height={pageHeight || height} />
                      ) : null}
                    </View>
                  ))}
                </Animated.ScrollView>
              )}

              {pages.length ? (
                <View style={styles.footer}>
                  {Progress && me ? (
                    <Progress
                      progress={progress}
                      pages={pages.length}
                      width={width - 40}
                      look={me.look}
                      seed={me.seed}
                      costume={costume}
                    />
                  ) : (
                    <View style={styles.dots}>
                      {pages.map((p, i) => (
                        <PageDot key={p.key} active={i === page} />
                      ))}
                    </View>
                  )}
                  <NextButton label={page >= last ? 'Done' : 'Next'} onPress={next} />
                </View>
              ) : null}
            </View>
          </Animated.View>
          {opening ? (
            <WrappedIntro me={opening.me} costume={opening.costume} year={year} rival={!!w?.rival} onDone={onIntroDone} />
          ) : null}
        </WrappedCostumeContext.Provider>
      </WrappedThemeContext.Provider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  centerText: { textAlign: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 20, paddingRight: 12, paddingVertical: 8 },
  footer: { paddingHorizontal: 20, gap: 16 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, minHeight: 16 },
});
