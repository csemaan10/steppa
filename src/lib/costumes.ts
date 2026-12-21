import 'expo-sqlite/localStorage/install';

/**
 * Hero costumes a character can wear in the Showdown Wrapped theme. Our own designs in the spirit
 * of big superhero team-up films: no real characters' names, logos or emblems. Each one replaces
 * the outfit (and covers hair and face where its mask or helmet does) on any hair, face, glasses,
 * facial hair, top, bottom and fit, so no combination pokes through.
 */
export const COSTUMES = [
  'armour', 'captain', 'thunder', 'claws', 'visor', 'ironmask',
  'cards', 'panther', 'wings', 'horns', 'magnet', 'weather',
] as const;
export type CostumeKey = (typeof COSTUMES)[number];

export const COSTUME_INFO: Record<CostumeKey, { name: string; blurb: string }> = {
  armour: { name: 'Armour', blurb: 'Crimson and gold plates, a full helmet with a glowing visor slit' },
  captain: { name: 'Captain', blurb: 'Navy suit, open helmet, a round ringed shield on the back' },
  thunder: { name: 'Thunder', blurb: 'Dark scale armour, a red cape and a short hammer' },
  claws: { name: 'Claws', blurb: 'Yellow and navy suit, a pointed cowl and three claws' },
  visor: { name: 'Visor', blurb: 'Navy and gold team suit with a red band visor' },
  ironmask: { name: 'Iron mask', blurb: 'A green hooded cloak over steel and a metal mask' },
  cards: { name: 'Cards', blurb: 'A long trench coat, a magenta cowl, a staff and a glowing fan of cards' },
  panther: { name: 'Panther', blurb: 'A sleek black suit traced in silver, a full mask with pointed ears' },
  wings: { name: 'Wings', blurb: 'Red and white flight suit, goggles and folded metal wings' },
  horns: { name: 'Horns', blurb: 'Green and gold armour, a horned gold helmet and a green cape' },
  magnet: { name: 'Magnet', blurb: 'A crimson suit, a rounded helmet and a long purple cape' },
  weather: { name: 'Weather', blurb: 'A black suit, a sweeping white cape and a silver circlet' },
};

const KEY = 'steppa:wrapped-costume';

export function readCostume(): CostumeKey | null {
  try {
    const saved = localStorage.getItem(KEY);
    return COSTUMES.includes(saved as CostumeKey) ? (saved as CostumeKey) : null;
  } catch {
    return null;
  }
}

export function saveCostume(costume: CostumeKey) {
  try {
    localStorage.setItem(KEY, costume);
  } catch {}
}
