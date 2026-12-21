/** Showdown's colours: a near-black night, cool steel, and one emerald glow. */
export const C = {
  /** The night itself. */
  night: '#07090A',
  /** Panels and map rings: a step up from the night. */
  surface: '#0C1110',
  /** Ring tracks. */
  track: '#1C2723',
  /** Steel text, brightest to quietest. */
  ink: '#EEF2EF',
  steel: '#E8EDEA',
  body: '#C9D3CE',
  header: '#AEB8B2',
  muted: '#9FB0A7',
  /** Hairlines: the frame rim, resting dots and the track, then a brighter outline. */
  rim: '#22302A',
  hairline: '#2E3B34',
  outline: '#5E6E66',
  /** The emerald, what sits on it, and the paler second lap of a ring. */
  green: '#34E27A',
  onGreen: '#04140B',
  mint: '#C9F9DC',
  /** The soft glow behind the big numbers. */
  glow: 'rgba(52,226,122,0.55)',
} as const;

/** Fonts, by the name they're loaded under. */
export const F = {
  display: 'BebasNeue_400Regular',
  light: 'Oswald_300Light',
  regular: 'Oswald_400Regular',
  medium: 'Oswald_500Medium',
} as const;
