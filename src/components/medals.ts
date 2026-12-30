import type { YearMedals } from '@/lib/api';

/** Medals filtered to a year, or null for all time. */
export type MedalYear = number | null;

/** The years to filter medals by: every year with medals, and this one, newest first. */
export function medalYears(medals: readonly Pick<YearMedals, 'year'>[]): number[] {
  return [...new Set([new Date().getFullYear(), ...medals.map((m) => m.year)])].sort((a, b) => b - a);
}

/** Medals added up over the chosen year, or all time. */
export function medalsIn(medals: readonly YearMedals[], year: MedalYear): Omit<YearMedals, 'year'> {
  const total = { gold: 0, silver: 0, bronze: 0 };
  for (const m of medals) {
    if (year !== null && m.year !== year) continue;
    total.gold += m.gold;
    total.silver += m.silver;
    total.bronze += m.bronze;
  }
  return total;
}
