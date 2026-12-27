// Shared fixtures for the costume check and the contact sheets.

const ENTRANCE_POSES = [
  'e-jump',
  'e-fly',
  'e-lantern',
  'e-web',
  'e-cards',
  'e-cars',
  'e-pop',
  'e-jet',
  'e-chute',
  'e-horse',
  'e-carpet',
  'e-ufo',
  'e-zip',
];
const POSTCARD_POSES = ['p-peace', 'p-salute', 'p-crossed', 'p-hips'];
const IDLES = [
  'smile',
  'wave',
  'flex',
  'dance',
  'jump',
  'lounge',
  'sleep',
  'soccer',
  'basket',
  'vbspike',
  'vbset',
  'vbbump',
  'knit',
  'walk',
  'archery',
  'guitar',
  'jumprope',
  'yoga',
  'run',
  'skate',
  'boxing',
  'tennis',
  'meditate',
  'webswing',
  'cardthrow',
  'hero',
  'construct',
  'flight',
  'shield',
  'thunder',
  'speedster',
  'weights',
  'claws',
  'eyebeam',
  'spell',
];
/** Each hero costume's power move. */
const POWERS = [
  'pw-armour',
  'pw-captain',
  'pw-thunder',
  'pw-claws',
  'pw-visor',
  'pw-ironmask',
  'pw-cards',
  'pw-panther',
  'pw-wings',
  'pw-horns',
  'pw-magnet',
  'pw-weather',
  'pw-web',
  'pw-four',
];
/** Every move the rig can play. */
const MOTIONS = [...IDLES, 'cheer', 'sad', ...ENTRANCE_POSES, ...POSTCARD_POSES, ...POWERS];

/**
 * Sentinel colours for the look's own outfit, hair, skin and so on: no costume draw may use the
 * outfit's, and only the parts a costume leaves showing may use the others.
 */
const SENTINEL = {
  skin: '#0A0B01',
  hairColor: '#0A0B02',
  eyeColor: '#0A0B03',
  topColor: '#0A0B04',
  sleeveColor: '#0A0B05',
  pantsColor: '#0A0B06',
  shoeColor: '#0A0B07',
  watchColor: '#0A0B08',
  glassesColor: '#0A0B09',
};

function looksFor(character) {
  const base = {
    skin: '#C68642',
    hair: 'afro',
    hairColor: '#4E342E',
    eyeColor: '#2E6DB4',
    expression: 'happy',
    glasses: 'square',
    glassesColor: null,
    facialHair: 'beard',
    freckles: true,
    top: 'hoodie',
    topFit: 'baggy',
    topColor: '#43A047',
    sleeveColor: '#FDD835',
    pattern: 'star',
    bottom: 'skirt',
    bottomFit: 'baggy',
    pantsColor: '#AD1457',
    shoeColor: '#FF6D00',
    watch: 'smart',
    watchColor: '#E53935',
    idle: 'smile',
    entrance: 'rise',
    pets: ['bird'],
  };
  const faces = [
    { facialHair: 'beard', glasses: 'round' },
    { facialHair: 'moustache', glasses: 'oversized', expression: 'grin' },
    { facialHair: 'goatee', glasses: 'visor' },
    { facialHair: 'stubble', glasses: 'aviator', expression: 'angry' },
    { facialHair: 'disconnected', glasses: 'browline', expression: 'surprised' },
    { facialHair: 'none', glasses: 'shades', expression: 'wink' },
    { facialHair: 'beard', glasses: 'monocle', hair: 'long' },
    { facialHair: 'none', glasses: 'cateye', hair: 'bun' },
    { facialHair: 'none', glasses: 'sport', hair: 'mohawk' },
    { facialHair: 'goatee', glasses: 'heart', hair: 'longcurly' },
    { facialHair: 'none', glasses: 'none', hair: 'bald' },
  ].map((f) => ({ ...base, ...f }));
  void character;
  return { busy: base, faces };
}

module.exports = { MOTIONS, ENTRANCE_POSES, POSTCARD_POSES, IDLES, POWERS, SENTINEL, looksFor };
