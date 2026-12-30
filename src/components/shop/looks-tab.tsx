import { Fragment, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Text } from 'react-native-paper';

import { GAP, ItemTile, stepsLock, useTileSize } from '@/components/shop/item-tile';
import { shortSteps } from '@/components/world-parts';
import { destinationNamed } from '@/lib/pet-adventures';
import { isFresh, type Fresh } from '@/lib/shop';
import { glass, solidFill } from '@/theme/surfaces';
import { Button } from '@/ui/primitives/button';
import { PressableScale } from '@/ui/primitives/pressable-scale';
import { SectionHeader } from '@/ui/primitives/section-header';
import {
  choiceLevel,
  COLOURABLE_SLOTS,
  colourKey,
  ITEM_COLOURS,
  LEVELS,
  slotColourKey,
  type Picks,
  type Slot,
  type WorldDef,
} from '@/lib/world';
import { useAppTheme, withAlpha } from '@/theme';

/** Who your pet is rather than what it wears: set in PetIdentity, with its name, not in the wardrobe. */
export const IDENTITY_SLOTS = ['species'];

/** A tab of the wardrobe: its name, its icon, and the slots on it, in order. */
export type WardrobeGroup = { id: string; title: string; icon: string; slots: string[] };

/**
 * The wardrobe's tabs. A slot not listed here goes on the last one, so a new slot never goes missing;
 * Souvenirs comes after them when there are souvenirs to show.
 */
const WARDROBE_GROUPS: WardrobeGroup[] = [
  { id: 'pet', title: 'Pet', icon: 'paw', slots: ['coat', 'pattern', 'eyes', 'aura'] },
  { id: 'clothes', title: 'Clothes', icon: 'tshirt-crew', slots: ['hat', 'glasses', 'collar', 'outfit', 'kicks'] },
  { id: 'home', title: 'Home', icon: 'home-variant', slots: ['house', 'bed', 'bowl', 'yard', 'sky'] },
  {
    id: 'fun',
    title: 'Fun',
    icon: 'party-popper',
    slots: ['toy', 'buddy', 'friend', 'fun', 'fun2', 'party', 'flag', 'season', 'keepsake'],
  },
];

/** The souvenirs' tab. */
const SOUVENIRS = 'souvenirs';

/** The group a slot is on: the last one if it isn't listed. */
function groupOf(slot: string): WardrobeGroup {
  return WARDROBE_GROUPS.find((g) => g.slots.includes(slot)) ?? WARDROBE_GROUPS[WARDROBE_GROUPS.length - 1]!;
}

/** The wardrobe's slots: the ones to dress now, and the ones still to unlock by walking. */
function wardrobeSlots(def: WorldDef, level: number, owned: ReadonlySet<string>) {
  const looks = def.slots.filter((s) => !IDENTITY_SLOTS.includes(s.id));
  // Something bought for a slot shows it early; the seasonal and keepsake slots only hold such things.
  const owns = (slot: Slot) => slot.choices.some((c) => c.shop && owned.has(c.id));
  return {
    unlocked: looks.filter((s) => (s.level <= level && !s.shop) || owns(s)),
    locked: looks.filter((s) => s.level > level && !s.shop && !owns(s)),
  };
}

const hasFresh = (slot: Slot, fresh: Fresh | null) => slot.choices.some((c) => isFresh(slot, c, fresh));

/** Whether milestones just reached brought new looks, so the shop opens on the wardrobe. */
export function hasFreshLooks(def: WorldDef, level: number, fresh: Fresh | null, owned: ReadonlySet<string>): boolean {
  return wardrobeSlots(def, level, owned).unlocked.some((s) => hasFresh(s, fresh));
}

type Props = {
  def: WorldDef;
  level: number;
  /** Destinations it has been to (src/lib/pet-adventures.ts): their souvenirs are its to wear. */
  visited: Set<string>;
  /** A souvenir just brought home, marked new and opened on. */
  newSouvenir: string | null;
  /** What's worn now, for every unlocked slot. */
  picks: Picks;
  /** Milestones just reached: their looks are marked new and their tab opened on. */
  fresh: Fresh | null;
  onPick: (slot: string, choice: string) => void;
  /** Things bought with treats, and keepsakes from full passport pages. */
  owned: ReadonlySet<string>;
  /** Another tab was chosen, so the shop scrolls back to the top. */
  onPage?: () => void;
};

/**
 * The wardrobe: a row of tabs (Pet, Clothes, Home, Fun, and Souvenirs), each showing its slots one
 * under another, every one a shelf of tiles. Tap a look to put it on (and choose its colour, for things
 * that come in colours). Slots still to unlock sit at the bottom as rows that open to show what's coming.
 *
 * A souvenir just brought home opens on Souvenirs; otherwise a milestone's new looks open their tab.
 */
export function LooksTab({ def, level, visited, newSouvenir, picks, fresh, onPick, owned, onPage }: Props) {
  // The shelf whose worn thing is having its colour chosen.
  const [colouring, setColouring] = useState<string | null>(null);
  // Locked slots opened to see what's coming.
  const [peeking, setPeeking] = useState<ReadonlySet<string>>(new Set());
  const tile = useTileSize();
  const { unlocked, locked } = wardrobeSlots(def, level, owned);
  const wearable = (slot: Slot) => slot.choices.filter((c) => !c.shop || owned.has(c.id));
  const yours = (slot: Slot) => wearable(slot).filter((c) => c.shop || choiceLevel(slot, c) <= level);
  const souvenirs = def.souvenirs ?? [];
  // A trip's souvenir is yours once it has been there; a keepsake once the server says the page is full.
  const hasSouvenir = (s: (typeof souvenirs)[number]) => (s.full ? owned.has(s.choice.id) : visited.has(s.from));

  // The tabs: each group with something in it, then Souvenirs.
  const groups = [
    ...WARDROBE_GROUPS.map((g) => {
      const open = unlocked.filter((s) => groupOf(s.id) === g);
      return {
        id: g.id,
        title: g.title,
        icon: g.icon,
        unlocked: open,
        locked: locked.filter((s) => groupOf(s.id) === g),
        fresh: open.some((s) => hasFresh(s, fresh)),
      };
    }).filter((g) => g.unlocked.length || g.locked.length),
    ...(souvenirs.length
      ? [{ id: SOUVENIRS, title: 'Souvenirs', icon: 'bag-suitcase', unlocked: [], locked: [], fresh: !!newSouvenir }]
      : []),
  ];

  const [group, setGroup] = useState(() => {
    if (newSouvenir && souvenirs.length) return SOUVENIRS;
    const first = unlocked.find((s) => hasFresh(s, fresh));
    return first ? groupOf(first.id).id : (groups[0]?.id ?? SOUVENIRS);
  });
  // A souvenir brought home while the shop is open (after its reveal) opens Souvenirs.
  const [shownSouvenir, setShownSouvenir] = useState(newSouvenir);
  if (newSouvenir !== shownSouvenir) {
    setShownSouvenir(newSouvenir);
    if (newSouvenir) setGroup(SOUVENIRS);
  }
  // A tab that's gone falls back to the first.
  const current = groups.find((g) => g.id === group) ?? groups[0];

  function choose(id: string) {
    if (id === current?.id) return;
    setGroup(id);
    setColouring(null);
    setPeeking(new Set());
    onPage?.();
  }

  function peek(slot: string) {
    const next = new Set(peeking);
    if (!next.delete(slot)) next.add(slot);
    setPeeking(next);
  }

  // ---------- Shelves ----------

  function renderShelf(slot: Slot) {
    const colourable = COLOURABLE_SLOTS.includes(slot.id);
    const worn = picks[slot.id];
    const wornChoice = worn && worn !== 'none' ? slot.choices.find((c) => c.id === worn) : undefined;
    const choosing = colourable && colouring === slot.id && wornChoice;
    return (
      <>
        <View style={styles.grid}>
          {wearable(slot).map((choice) => {
            const none = choice.id === 'none';
            // Taking something off is always free, even on a shelf shown early for something bought.
            const at = choice.shop || none ? 0 : choiceLevel(slot, choice);
            // A shelf shown early has nothing on it until something's put on: that's None.
            const equipped = worn === choice.id || (none && !worn);
            const hasColours = colourable && choice.id !== 'none';
            return (
              <ItemTile
                key={choice.id}
                choice={choice}
                size={tile}
                worn={equipped}
                lock={at > level ? stepsLock(at) : null}
                fresh={isFresh(slot, choice, fresh)}
                // Putting something on opens its colours; tapping it again closes them.
                onPress={() => {
                  if (!equipped) onPick(slot.id, choice.id);
                  setColouring(hasColours && !(equipped && colouring === slot.id) ? slot.id : null);
                }}
                pressableWorn={hasColours}
              />
            );
          })}
        </View>
        {choosing ? (
          <ColourPicker
            label={wornChoice.label}
            current={picks[slotColourKey(slot.id)]}
            onChoose={(colour) => onPick(colourKey(slot.id, wornChoice.id), colour)}
            onDone={() => setColouring(null)}
          />
        ) : null}
      </>
    );
  }

  function renderSouvenirs() {
    return (
      <View style={styles.grid}>
        {souvenirs.map((souvenir) => {
          const { from, slot, choice, full } = souvenir;
          const place = destinationNamed(from)?.name ?? from;
          const worn = picks[slot] === choice.id;
          return (
            <ItemTile
              key={choice.id}
              choice={choice}
              size={tile}
              worn={worn}
              lock={
                hasSouvenir(souvenir)
                  ? null
                  : full
                    ? { note: `Fill ${place}`, spoken: `for filling the ${place} page of the passport`, kind: 'keepsake' }
                    : { note: place, spoken: `a souvenir from ${place}`, kind: 'souvenir' }
              }
              fresh={choice.id === newSouvenir}
              // Tap one you're wearing to take it off.
              onPress={() => onPick(slot, worn ? 'none' : choice.id)}
              pressableWorn
            />
          );
        })}
      </View>
    );
  }

  function renderLocked(slot: Slot) {
    return (
      <View style={styles.grid}>
        {slot.choices
          .filter((c) => !c.shop)
          .map((choice) => (
            <ItemTile
              key={choice.id}
              choice={choice}
              size={tile}
              worn={false}
              lock={stepsLock(choiceLevel(slot, choice))}
              fresh={false}
            />
          ))}
      </View>
    );
  }

  function renderGroup(g: NonNullable<typeof current>) {
    if (g.id === SOUVENIRS) {
      return (
        <>
          <SectionHeader title="Souvenirs" note={`${souvenirs.filter(hasSouvenir).length} of ${souvenirs.length}`} />
          {renderSouvenirs()}
        </>
      );
    }
    return (
      <>
        {g.unlocked.map((slot) => (
          <Fragment key={slot.id}>
            <SectionHeader title={slot.title} note={`${yours(slot).length} of ${wearable(slot).length}`} />
            {renderShelf(slot)}
          </Fragment>
        ))}
        {g.locked.length ? (
          <View style={styles.lockedList}>
            {g.locked.map((slot) => (
              <Fragment key={slot.id}>
                <LockedRow slot={slot} open={peeking.has(slot.id)} onPress={() => peek(slot.id)} />
                {peeking.has(slot.id) ? renderLocked(slot) : null}
              </Fragment>
            ))}
          </View>
        ) : null}
      </>
    );
  }

  return (
    <View style={styles.page}>
      <View accessibilityRole="tablist" style={styles.groupTabs}>
        {groups.map((g) => (
          <GroupTab
            key={g.id}
            title={g.title}
            icon={g.icon}
            fresh={g.fresh}
            selected={g.id === current?.id}
            onPress={() => choose(g.id)}
          />
        ))}
      </View>
      {current ? renderGroup(current) : null}
    </View>
  );
}

/**
 * One of the wardrobe's tabs: its icon in a round disc, and its name. The one showing sits on a solid
 * fill, its disc filled with the theme's colour; the rest are glass. A dot marks something new on it.
 */
function GroupTab({
  title,
  icon,
  fresh,
  selected,
  onPress,
}: {
  title: string;
  icon: string;
  fresh: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  const primary = theme.colors.primary;
  return (
    <PressableScale
      onPress={onPress}
      pressedScale={0.95}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={fresh ? `${title}, new` : title}
      style={[
        glass(theme, 'small'),
        styles.groupTab,
        selected && { experimental_backgroundImage: 'none', backgroundColor: solidFill(theme), borderColor: 'transparent' },
      ]}>
      <View style={[styles.disc, { backgroundColor: selected ? primary : withAlpha(primary, 0.12) }]}>
        <Icon source={icon} size={22} color={selected ? theme.colors.onPrimary : primary} />
        {fresh ? <View style={[styles.dot, { backgroundColor: primary, borderColor: solidFill(theme) }]} /> : null}
      </View>
      <Text
        variant="labelMedium"
        numberOfLines={2}
        style={[styles.bold, styles.groupLabel, { color: selected ? primary : theme.colors.onSurface }]}>
        {title}
      </Text>
    </PressableScale>
  );
}

/** A slot still to unlock: dimmed, with the steps it needs. Opens to show what's on it. */
function LockedRow({ slot, open, onPress }: { slot: Slot; open: boolean; onPress: () => void }) {
  const theme = useAppTheme();
  const muted = theme.colors.onSurfaceVariant;
  const steps = shortSteps(LEVELS[slot.level]!);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${slot.title}, unlocks at ${steps} steps`}
      style={({ pressed }) => [styles.lockedRow, { backgroundColor: withAlpha(theme.colors.onSurface, pressed ? 0.08 : 0.04) }]}>
      <Icon source="lock" size={16} color={muted} />
      <Text variant="bodyLarge" numberOfLines={2} style={[styles.flex, { color: muted }]}>
        {slot.title}
      </Text>
      <Text variant="bodySmall" style={[styles.lockedSteps, { color: muted }]}>
        Unlocks at {steps} steps
      </Text>
      <Icon source={open ? 'chevron-up' : 'chevron-down'} size={18} color={muted} />
    </Pressable>
  );
}

/**
 * The colours the worn thing on a shelf comes in: its own, and a row of swatches. Choosing one puts
 * it on at once (the pet above twirls into it).
 */
function ColourPicker({
  label,
  current,
  onChoose,
  onDone,
}: {
  label: string;
  /** The ITEM_COLOURS id it's worn in, if not its own colours. */
  current: string | undefined;
  /** An ITEM_COLOURS id, or 'original' for its own colours. */
  onChoose: (colour: string) => void;
  onDone: () => void;
}) {
  const theme = useAppTheme();
  return (
    <View style={[glass(theme), styles.colours]}>
      <View style={styles.coloursHead}>
        <Text variant="titleSmall" numberOfLines={1} style={[styles.bold, styles.flex]}>
          {`${label} colour`}
        </Text>
        <Button compact onPress={onDone}>
          Done
        </Button>
      </View>
      <View style={styles.swatches}>
        <Swatch label="Its own colours" selected={!current} onPress={() => onChoose('original')}>
          <Icon source="restore" size={18} color={theme.colors.onSurfaceVariant} />
        </Swatch>
        {ITEM_COLOURS.map((colour) => (
          <Swatch
            key={colour.id}
            label={colour.label}
            color={colour.swatch}
            selected={current === colour.id}
            onPress={() => onChoose(colour.id)}
          />
        ))}
      </View>
    </View>
  );
}

/** One colour to choose: a round swatch, ringed in the theme's colour when it's the one worn. */
function Swatch({
  label,
  color,
  selected,
  onPress,
  children,
}: {
  label: string;
  color?: string;
  selected: boolean;
  onPress: () => void;
  children?: ReactNode;
}) {
  const theme = useAppTheme();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      hitSlop={4}
      pressedScale={0.92}
      style={[styles.swatchRing, { borderColor: selected ? theme.colors.primary : 'transparent' }]}>
      <View
        style={[
          styles.colourSwatch,
          color ? { backgroundColor: color } : { backgroundColor: withAlpha(theme.colors.onSurface, 0.06) },
        ]}>
        {children}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  page: { gap: 12 },
  groupTabs: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  groupTab: { flex: 1, alignItems: 'center', gap: 6, paddingTop: 10, paddingBottom: 8, paddingHorizontal: 2, borderRadius: 18 },
  disc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: -1, right: -1, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  groupLabel: { textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  lockedList: { gap: 8, marginTop: 8 },
  lockedSteps: { flexShrink: 1, textAlign: 'right' },
  lockedRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14, borderRadius: 14 },
  colours: { gap: 8, paddingHorizontal: 14, paddingTop: 6, paddingBottom: 14, borderRadius: 20 },
  coloursHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  swatchRing: { width: 42, height: 42, borderRadius: 21, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  colourSwatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.22)',
  },
});
