import 'expo-sqlite/localStorage/install';

/**
 * Hero costumes a character can wear in the Showdown Wrapped theme. Our own designs in the spirit
 * of big superhero team-up films: no real characters' names, logos or emblems. Each one replaces
 * the outfit (and covers hair and face where its mask or helmet does) on any hair, face, glasses,
 * facial hair, top, bottom and fit, so no combination pokes through.
 */
export const COSTUMES = [
  'armour',
  'captain',
  'thunder',
  'claws',
  'visor',
  'ironmask',
  'cards',
  'panther',
  'wings',
  'horns',
  'magnet',
  'weather',
  'web',
  'four',
] as const;
export type CostumeKey = (typeof COSTUMES)[number];

export const COSTUME_INFO: Record<CostumeKey, { name: string; blurb: string }> = {
  armour: { name: 'Iron Guy', blurb: 'Red and gold plating, head to toe' },
  captain: { name: 'Captain', blurb: 'Navy suit with a shield on your back' },
  thunder: { name: 'Thunder', blurb: 'Red cape and a big hammer' },
  claws: { name: 'Claws', blurb: 'Yellow suit with the claws out' },
  visor: { name: 'Visor', blurb: 'Navy and gold with a red visor' },
  ironmask: { name: 'Mr Doom', blurb: 'Green hood, iron mask in hand' },
  cards: { name: 'Cards', blurb: 'Trench coat and a fan of glowing cards' },
  panther: { name: 'Panther', blurb: 'Black suit with silver trim and cat ears' },
  wings: { name: 'Wings', blurb: 'Flight suit and metal wings' },
  horns: { name: 'Horns', blurb: 'Gold horns and a green cape' },
  magnet: { name: 'Magnet', blurb: 'Red suit and a long purple cape' },
  weather: { name: 'Weather', blurb: 'Black suit and a big white cape' },
  web: { name: 'Web', blurb: 'Red and blue, mask in hand' },
  four: { name: 'Four', blurb: 'Blue team suit, stretchy arms' },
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
