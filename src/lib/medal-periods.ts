// Medal tallies over a year, month or week, from each medal's day. Weeks run Monday to Sunday.

import { addDays, toDayKey } from '@/lib/dates';

/** A medal: who won it, the day (YYYY-MM-DD) and the place (1 = gold). */
export type MedalDay = { user_id: string; day: string; place: number };
export type MedalScope = 'all' | 'year' | 'month' | 'week';
export type MedalCount = { gold: number; silver: number; bronze: number };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** A day key's date at noon, clear of daylight-saving edges. */
const dateOf = (day: string) => new Date(`${day}T12:00:00`);

/** The Monday starting a day's week, as a day key. */
function weekOf(day: string): string {
  const d = dateOf(day);
  return toDayKey(addDays(d, -((d.getDay() + 6) % 7)));
}

/** Which period of a scope a day falls in: "2026", "2026-12", or the week's Monday. */
export function periodOf(scope: Exclude<MedalScope, 'all'>, day: string): string {
  return scope === 'year' ? day.slice(0, 4) : scope === 'month' ? day.slice(0, 7) : weekOf(day);
}

/** A scope's periods to step through: the current one and every one with medals, newest first. */
export function periodsFor(scope: Exclude<MedalScope, 'all'>, medals: readonly MedalDay[], today = new Date()): string[] {
  const keys = new Set([periodOf(scope, toDayKey(today)), ...medals.map((m) => periodOf(scope, m.day))]);
  return [...keys].sort().reverse();
}

/** How a period reads: "2026", "December" (this year) or "Dec 2025", "This week" or "Dec 1–7". */
export function periodLabel(scope: Exclude<MedalScope, 'all'>, key: string, today = new Date()): string {
  const year = String(today.getFullYear());
  if (scope === 'year') return key;
  if (scope === 'month') {
    const month = Number(key.slice(5, 7)) - 1;
    return key.startsWith(year) ? LONG_MONTHS[month]! : `${MONTHS[month]} ${key.slice(0, 4)}`;
  }
  const thisWeek = weekOf(toDayKey(today));
  if (key === thisWeek) return 'This week';
  if (key === toDayKey(addDays(dateOf(thisWeek), -7))) return 'Last week';
  const start = dateOf(key);
  const end = addDays(start, 6);
  const from = `${MONTHS[start.getMonth()]} ${start.getDate()}`;
  const to = end.getMonth() === start.getMonth() ? `${end.getDate()}` : `${MONTHS[end.getMonth()]} ${end.getDate()}`;
  return `${from}–${to}${key.startsWith(year) ? '' : `, ${key.slice(0, 4)}`}`;
}

/** Each player's medals in a period (or all time, with no period). */
export function countMedals(
  medals: readonly MedalDay[],
  scope: MedalScope,
  period: string | null
): Map<string, MedalCount> {
  const out = new Map<string, MedalCount>();
  for (const m of medals) {
    if (scope !== 'all' && periodOf(scope, m.day) !== period) continue;
    const count = out.get(m.user_id) ?? { gold: 0, silver: 0, bronze: 0 };
    if (m.place === 1) count.gold++;
    else if (m.place === 2) count.silver++;
    else if (m.place === 3) count.bronze++;
    out.set(m.user_id, count);
  }
  return out;
}
