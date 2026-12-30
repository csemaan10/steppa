import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Icon, Text } from 'react-native-paper';

import { SpendButton } from '@/components/game/spend-button';
import { GAP, ItemTile, useTileSize, type Lock } from '@/components/shop/item-tile';
import type { ShopPrice } from '@/lib/api';
import { onSale, saleMonths, SECTION_TITLES, SECTIONS, SHOP, subsections, type ShopSection, type ShopThing } from '@/lib/shop';
import type { Choice, Picks, WorldDef } from '@/lib/world';
import { useAppTheme } from '@/theme';
import { glass } from '@/theme/surfaces';
import { Button } from '@/ui/primitives/button';
import { FilterChip } from '@/ui/primitives/filter-chip';
import { SectionHeader } from '@/ui/primitives/section-header';

type Props = {
  def: WorldDef;
  /** What's worn now (and whatever is being tried on). */
  picks: Picks;
  /** Things bought with treats, and keepsakes from full passport pages. */
  owned: ReadonlySet<string>;
  /** What the shop sells, by item (empty before migration 021). */
  prices: ReadonlyMap<string, ShopPrice>;
  /** Shown on the pet above before you buy it (the shop floats a BuyCard for it). */
  trying: ShopThing | null;
  onTry: (thing: ShopThing | null) => void;
  onPick: (slot: string, choice: string) => void;
};

/**
 * Things to buy with treats. Chips across the top choose a department; one that sells more than one
 * kind (Clothes: outfits, hats, accessories) opens a second row of kinds under it. Tap a thing to try
 * it on the pet above (the shop floats a BuyCard to buy it); one you own is put on.
 */
export function ShopTab({ def, picks, owned, prices, trying, onTry, onPick }: Props) {
  const theme = useAppTheme();
  const tile = useTileSize();
  const [department, setDepartment] = useState<ShopSection | 'all'>('all');
  const [kind, setKind] = useState('all');

  const forSale = SHOP.filter((t) => prices.get(t.id)?.treats && choiceFor(def, t));
  const thingsIn = (section: ShopSection) => forSale.filter((t) => t.section === section);
  const departments = SECTIONS.filter((s) => thingsIn(s).length);
  const section = department !== 'all' && departments.includes(department) ? department : null;
  const kinds = section ? subsections(thingsIn(section)) : [];
  const sub = kinds.length > 1 ? kinds.find((k) => k.slot === kind) : undefined;
  const showing = section ? (sub ? sub.things : thingsIn(section)) : forSale;

  // The tiles are built a few rows at a time, a frame apart: the first rows show at once rather than
  // waiting on everything below them.
  const [built, setBuilt] = useState(FIRST_TILES);
  useEffect(() => {
    if (built >= showing.length) return;
    const frame = requestAnimationFrame(() => setBuilt((n) => n + MORE_TILES));
    return () => cancelAnimationFrame(frame);
  }, [built, showing.length]);

  function filter(next: ShopSection | 'all', nextKind = 'all') {
    setDepartment(next);
    setKind(nextKind);
    setBuilt(FIRST_TILES);
  }

  // The latest of what a tap needs, so the tiles can keep one handler and only re-render when their
  // own state changes (trying something on would otherwise re-render every tile in the shop).
  const latest = useRef({ trying, onTry, onPick });
  useLayoutEffect(() => {
    latest.current = { trying, onTry, onPick };
  });
  const press = useCallback((thing: ShopThing, mine: boolean) => {
    const now = latest.current;
    // Yours is put on; anything else is tried on, and tapped again to put back.
    if (mine) now.onPick(thing.slot, thing.id);
    else now.onTry(now.trying?.id === thing.id ? null : thing);
  }, []);

  if (!forSale.length) {
    return (
      <Text variant="bodyMedium" style={[styles.empty, { color: theme.colors.onSurfaceVariant }]}>
        Nothing for sale yet.
      </Text>
    );
  }

  // How many of the tiles before each list are built, so each list knows how many of its own to build.
  let budget = built;
  function renderGrid(things: ShopThing[]) {
    const now = things.slice(0, Math.max(0, budget));
    budget -= things.length;
    return (
      <View style={styles.grid}>
        {now.map((thing) => {
          const mine = owned.has(thing.id);
          return (
            <ShopTile
              key={thing.id}
              thing={thing}
              choice={choiceFor(def, thing)!}
              cost={prices.get(thing.id)!}
              size={tile}
              mine={mine}
              worn={mine && picks[thing.slot] === thing.id}
              trying={trying?.id === thing.id}
              onPress={press}
            />
          );
        })}
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow} contentContainerStyle={styles.chips}>
        <FilterChip label="All" selected={!section} onPress={() => filter('all')} />
        {departments.map((s) => (
          <FilterChip key={s} label={SECTION_TITLES[s]} selected={section === s} onPress={() => filter(s)} />
        ))}
      </ScrollView>
      {/* A department's kinds, on a row of their own under it. */}
      {kinds.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow} contentContainerStyle={styles.chips}>
          <View style={styles.elbow}>
            <Icon source="subdirectory-arrow-right" size={18} color={theme.colors.onSurfaceVariant} />
          </View>
          <FilterChip label="All" selected={!sub} small onPress={() => filter(section!)} />
          {kinds.map((k) => (
            <FilterChip key={k.slot} label={k.title} selected={sub === k} small onPress={() => filter(section!, k.slot)} />
          ))}
        </ScrollView>
      ) : null}

      {section
        ? renderGrid(showing)
        : // Everything, a department at a time; one whose tiles aren't built yet waits, heading and all.
          departments.map((s) =>
            budget > 0 ? (
              <Fragment key={s}>
                <SectionHeader title={SECTION_TITLES[s]} note={yoursNote(thingsIn(s), owned)} />
                {renderGrid(thingsIn(s))}
              </Fragment>
            ) : null
          )}
    </View>
  );
}

/** Tiles built straight away: the rows on screen when the shop opens. */
const FIRST_TILES = 9;
/** Tiles built each frame after that. */
const MORE_TILES = 12;

/**
 * A thing for sale, on its tile: its price, "Yours", or when it's back in season. Only re-renders
 * when its own state changes.
 */
const ShopTile = memo(function ShopTile({
  thing,
  choice,
  cost,
  size,
  mine,
  worn,
  trying,
  onPress,
}: {
  thing: ShopThing;
  choice: Choice;
  cost: ShopPrice;
  size: number;
  mine: boolean;
  worn: boolean;
  trying: boolean;
  onPress: (thing: ShopThing, mine: boolean) => void;
}) {
  const lock = mine || onSale(cost) ? null : seasonLock(cost.months ?? []);
  return (
    <ItemTile
      choice={choice}
      size={size}
      worn={worn}
      lock={lock}
      price={mine || lock ? undefined : (cost.treats ?? undefined)}
      yours={mine}
      trying={trying}
      fresh={false}
      onPress={() => onPress(thing, mine)}
    />
  );
});

const choiceFor = (def: WorldDef, thing: ShopThing) =>
  def.slots.find((sl) => sl.id === thing.slot)?.choices.find((c) => c.id === thing.id);

function yoursNote(things: readonly ShopThing[], owned: ReadonlySet<string>): string {
  const mine = things.filter((t) => owned.has(t.id)).length;
  return mine === things.length ? 'All yours' : mine ? `${mine} of ${things.length}` : `${things.length}`;
}

/** Out of season: when it's next on sale. */
function seasonLock(months: readonly number[], now = new Date()): Lock {
  const month = now.getMonth() + 1;
  // The first of its months still to come, counting round into next year.
  const next = [...months].sort((a, b) => ((a - month + 12) % 12 || 12) - ((b - month + 12) % 12 || 12))[0];
  const when = next ? saleMonths([next]) : '';
  return {
    note: when ? `Back in ${when}` : 'Not this month',
    spoken: when ? `back on sale in ${when}` : 'not on sale this month',
    kind: 'season',
  };
}

/**
 * Buying what's being tried on: its name and what it is, the price, and Not now. The shop floats it
 * over the bottom of the screen, so it's in view however far down the shelf you've scrolled.
 */
export function BuyCard({
  thing,
  price,
  available,
  buying,
  onBuy,
  onCancel,
}: {
  thing: ShopThing;
  price: number;
  /** Treats to spend. */
  available: number;
  /** What's being bought right now. */
  buying: string | null;
  onBuy: () => void;
  onCancel: () => void;
}) {
  const theme = useAppTheme();
  return (
    <View style={[glass(theme, 'strong'), styles.buy]}>
      <View style={styles.flex}>
        <Text variant="titleSmall" style={styles.bold}>
          {thing.name}
        </Text>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {thing.blurb}
        </Text>
      </View>
      <View style={styles.buyActions}>
        <SpendButton
          label="Buy"
          price={price}
          compact
          disabled={available < price || !!buying}
          loading={buying === thing.id}
          onPress={onBuy}
          accessibilityLabel={`Buy ${thing.name} for ${price} treats`}
        />
        <Button compact onPress={onCancel}>
          Not now
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  page: { gap: 12 },
  empty: { textAlign: 'center', marginTop: 24 },
  // The chip rows run to the screen's edges, past the page's padding.
  chipRow: { marginHorizontal: -16 },
  chips: { gap: 6, paddingHorizontal: 16, alignItems: 'center' },
  elbow: { marginRight: -2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  buy: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20 },
  buyActions: { alignItems: 'center', gap: 2 },
});
