// Steppa Wrapped: a player's year on Steppa, worked out once when it's opened.
//
// The year runs from the day they joined (or New Year's Day, if they joined before it) to today, or
// to New Year's Eve once it's over. Steppa came out in September 2026, so the first Wrapped is
// mostly autumn: everything here counts from the join date, not from steps imported from before it.

import {
  getAdventures,
  getMyGroups,
  getProfile,
  getVisits,
  getWorld,
  type Profile,
  type WorldStatus,
} from '@/lib/api';
import type { CharacterLook } from '@/lib/character';
import { addDays, toDayKey } from '@/lib/dates';
import { getRoute, kmFromSteps, type Route } from '@/lib/journeys';
import { supabase } from '@/lib/supabase';
import { learnedTricks, levelOf } from '@/lib/world';

/** The days Wrapped can be opened: December 1 through January 1, for the year just gone. */
export function wrappedYear(now = new Date()): number | null {
  if (now.getMonth() === 11) return now.getFullYear();
  if (now.getMonth() === 0 && now.getDate() === 1) return now.getFullYear() - 1;
  return null;
}

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export type WrappedDay = { day: string; steps: number };

export type Wrapped = {
  year: number;
  profile: Profile;
  /** First and last day counted (YYYY-MM-DD). */
  from: string;
  to: string;
  /** Joined during the year: the first day is the join date, not New Year's Day. */
  joinedThisYear: boolean;
  /** Every day from `from` to `to`, oldest first, 0 where nothing was walked. */
  days: WrappedDay[];
  total: number;
  km: number;
  daysWalked: number;
  best: WrappedDay | null;
  /** Average steps on each weekday walked, Monday first. */
  weekdays: number[];
  /** Index into WEEKDAYS of the best one, or null with nothing walked. */
  topWeekday: number | null;
  goal: number;
  goalDays: number;
  /** The day the goal was beaten by the most, and by how much. */
  bestMargin: { day: string; over: number } | null;
  rival: Rival | null;
  /** Gold, silver and bronze won across their groups this year; null with none (or before migration 032). */
  medals: { gold: number; silver: number; bronze: number } | null;
  pet: PetYear | null;
  journeys: JourneyYear[];
};

export type Rival = {
  userId: string;
  name: string;
  look: CharacterLook | null;
  /** Finished days they placed right next to you. */
  together: number;
  /** Of those, the days you were the one ahead. */
  ahead: number;
};

export type PetYear = {
  status: WorldStatus;
  name: string | null;
  levelFrom: number;
  levelTo: number;
  tricks: number;
  trips: number;
  /** Places it went for the first time this year. */
  newPlaces: number;
  visits: number;
  /** Things bought for it this year. */
  bought: number;
};

export type JourneyYear = {
  groupName: string;
  route: Route;
  completedOn: string;
  /** Your steps and everyone's, while the group was on the route. */
  mine: number;
  everyone: number;
};

const inYear = (iso: string, year: number) => iso.slice(0, 4) === String(year);

/** Loads and works out a player's Wrapped for `year`. */
export async function loadWrapped(userId: string, year: number): Promise<Wrapped> {
  const today = toDayKey(new Date());
  const profile = await getProfile(userId);
  const joined = toDayKey(new Date(profile.created_at));
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  const from = joined > yearStart ? joined : yearStart;
  const to = today < yearEnd ? today : yearEnd;

  const [steps, rival, medals, pet, journeys] = await Promise.all([
    supabase.from('daily_steps').select('day, steps').eq('user_id', userId).gte('day', from).lte('day', to),
    loadRival(year),
    loadMedals(userId, year),
    loadPet(userId, year, from),
    loadJourneys(userId, year),
  ]);
  const byDay = new Map(((steps.data ?? []) as WrappedDay[]).map((d) => [d.day, d.steps]));

  // Every day in the window, walked or not, for the grid of days.
  const days: WrappedDay[] = [];
  for (let d = new Date(`${from}T12:00:00`); toDayKey(d) <= to; d = addDays(d, 1)) {
    const day = toDayKey(d);
    days.push({ day, steps: byDay.get(day) ?? 0 });
  }

  const walked = days.filter((d) => d.steps > 0);
  const total = walked.reduce((sum, d) => sum + d.steps, 0);
  const km = kmFromSteps(total);
  const best = walked.reduce<WrappedDay | null>((top, d) => (!top || d.steps > top.steps ? d : top), null);

  const sums = [0, 0, 0, 0, 0, 0, 0];
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const d of walked) {
    const i = (new Date(`${d.day}T12:00:00`).getDay() + 6) % 7;
    sums[i] += d.steps;
    counts[i]++;
  }
  const weekdays = sums.map((s, i) => (counts[i] ? Math.round(s / counts[i]!) : 0));
  const topWeekday = walked.length ? weekdays.indexOf(Math.max(...weekdays)) : null;

  const goal = profile.daily_goal;
  const hits = walked.filter((d) => d.steps >= goal);
  const top = hits.reduce<WrappedDay | null>((t, d) => (!t || d.steps > t.steps ? d : t), null);

  return {
    year,
    profile,
    from,
    to,
    joinedThisYear: joined > yearStart,
    days,
    total,
    km,
    daysWalked: walked.length,
    best,
    weekdays,
    topWeekday,
    goal,
    goalDays: hits.length,
    bestMargin: top ? { day: top.day, over: top.steps - goal } : null,
    rival,
    medals,
    pet,
    journeys,
  };
}

/** This year's medals across their groups, from migration 032; null with none or before it. */
async function loadMedals(userId: string, year: number): Promise<Wrapped['medals']> {
  const { data, error } = await supabase.rpc('profile_medals', { uid: userId });
  const row = (data as { year: number; gold: number; silver: number; bronze: number }[] | null)?.find((m) => m.year === year);
  if (error || !row || !(row.gold + row.silver + row.bronze)) return null;
  return { gold: row.gold, silver: row.silver, bronze: row.bronze };
}

/** The rival, from migration 033; null before it, or with nobody placed next to you. */
async function loadRival(year: number): Promise<Rival | null> {
  const { data, error } = await supabase.rpc('wrapped_rival', { y: year });
  const row = (data as { user_id: string; display_name: string; podium_character: CharacterLook | null; together: number; ahead: number }[] | null)?.[0];
  if (error || !row || !row.together) return null;
  return { userId: row.user_id, name: row.display_name, look: row.podium_character, together: row.together, ahead: row.ahead };
}

async function loadPet(userId: string, year: number, from: string): Promise<PetYear | null> {
  const status = await getWorld(userId).catch(() => null);
  if (!status) return null;
  const [adventures, visits, bought] = await Promise.all([
    getAdventures(userId),
    getVisits(userId),
    supabase.from('pet_purchases').select('created_at').eq('user_id', userId),
  ]);
  const { world, steps } = status;
  // Its steps before this year: everything it has grown with, less what was walked since it came
  // (or since New Year's Day, if it came before).
  const since = world.started_on > from ? world.started_on : from;
  const { data } = await supabase.from('daily_steps').select('steps').eq('user_id', userId).gte('day', since);
  const thisYear = ((data ?? []) as { steps: number }[]).reduce((sum, d) => sum + d.steps, 0);
  const levelFrom = world.started_on.slice(0, 4) === String(year) ? 0 : levelOf(Math.max(0, steps - thisYear));

  // Oldest first, so a place counts as new the first time it was visited.
  const trips = [...adventures].reverse();
  const seenBefore = new Set(trips.filter((a) => a.created_at.slice(0, 4) < String(year)).map((a) => a.place));
  const newPlaces = new Set(trips.filter((a) => inYear(a.created_at, year) && !seenBefore.has(a.place)).map((a) => a.place));

  return {
    status,
    name: world.picks[world.kind]?.name ?? null,
    levelFrom,
    levelTo: levelOf(steps),
    tricks: learnedTricks(world.treats_fed ?? 0).length,
    trips: adventures.filter((a) => inYear(a.created_at, year)).length,
    newPlaces: newPlaces.size,
    visits: visits.filter((v) => inYear(v.day, year)).length,
    bought: ((bought.data ?? []) as { created_at: string }[]).filter((b) => inYear(b.created_at, year)).length,
  };
}

/** Group journeys finished this year in groups you're in, with your share of the walking. */
async function loadJourneys(userId: string, year: number): Promise<JourneyYear[]> {
  const groups = await getMyGroups().catch(() => []);
  if (!groups.length) return [];
  const { data } = await supabase
    .from('group_journeys')
    .select('group_id, route, started_on, completed_on')
    .in(
      'group_id',
      groups.map((g) => g.id)
    )
    .gte('completed_on', `${year}-01-01`)
    .lte('completed_on', `${year}-12-31`)
    .order('completed_on');
  const done = (data ?? []) as { group_id: string; route: string; started_on: string; completed_on: string }[];
  const out = await Promise.all(
    done.map(async (j) => {
      const route = getRoute(j.route);
      if (!route) return null;
      const res = await supabase.rpc('group_journey_steps', { gid: j.group_id, from_day: j.started_on, to_day: j.completed_on });
      const rows = ((res.data ?? []) as { user_id: string; steps: number }[]).map((r) => ({ ...r, steps: Number(r.steps) }));
      return {
        groupName: groups.find((g) => g.id === j.group_id)?.name ?? 'Your group',
        route,
        completedOn: j.completed_on,
        mine: rows.find((r) => r.user_id === userId)?.steps ?? 0,
        everyone: rows.reduce((sum, r) => sum + r.steps, 0),
      };
    })
  );
  return out.filter((j): j is JourneyYear => !!j);
}
