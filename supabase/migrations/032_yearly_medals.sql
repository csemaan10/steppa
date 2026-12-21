-- Medals by year.
--
-- 1. The group board's medals (group_leaderboard's gold, silver and bronze) count this year only, so
--    everyone starts each year level. "This year" is the year of the group's first open day (as in
--    029, the day still going on somewhere in the group), so a new year starts on the board once it's
--    started for everyone, which is also when the old year's last medals are handed out.
-- 2. group_medal_days: each medal members have won in a group, with its day, for the trophy cabinet
--    to tally all time or by year, month or week.
-- 3. profile_medals: a player's medals across their groups, per year, for the trophy case.
--    profile_stats still gives the all-time totals.
--
-- Run in the Supabase SQL editor after 031, BEFORE publishing the app update that reads
-- group_medal_days and profile_medals. Safe to run again. Older builds keep working: the board just shows this year's
-- medals in them too, and their trophy cabinet counts this year only.

begin;

-- ---------- 1. The board's medals: this year only ----------

-- As in 029, with medals from the year of the group's first open day.
create or replace function public.group_leaderboard(gid uuid, from_day date, to_day date)
returns table (
  user_id uuid,
  username text,
  display_name text,
  avatar_color text,
  avatar_icon text,
  flair_icon text,
  flair_color text,
  flair_glow boolean,
  podium_character jsonb,
  total_steps bigint,
  active_days int,
  rank int,
  prev_rank int,
  streak int,
  gold int,
  silver int,
  bronze int
) language sql stable security invoker set search_path = public as $$
  with members as (
    select p.id, p.username, p.display_name, p.avatar_color, p.avatar_icon,
           p.flair_icon, p.flair_color, p.flair_glow, p.podium_character, p.daily_goal,
           m.joined_at::date as joined,
           (now() at time zone p.timezone)::date as local_today
    from group_members m
    join profiles p on p.id = m.user_id
    where m.group_id = gid
  ),
  final as (select min(local_today) as first_open_day from members),
  cur as (
    select m.id,
           coalesce(sum(s.steps), 0)::bigint as total,
           count(s.steps) filter (where s.steps > 0)::int as active
    from members m
    left join group_steps(gid, from_day, to_day) s on s.user_id = m.id
    group by m.id
  ),
  prev as (
    select m.id, coalesce(sum(s.steps), 0)::bigint as total
    from members m
    left join group_steps(gid, from_day - 1, to_day - 1) s on s.user_id = m.id
    group by m.id
  ),
  cur_ranked as (select id, total, active, rank() over (order by total desc)::int as r from cur),
  prev_ranked as (select id, rank() over (order by total desc)::int as r from prev),
  medals as (
    select d.user_id,
           count(*) filter (where d.place = 1)::int as gold,
           count(*) filter (where d.place = 2)::int as silver,
           count(*) filter (where d.place = 3)::int as bronze
    from final f
    cross join lateral group_day_places(gid, f.first_open_day) d
    join members m on m.id = d.user_id
    where d.day >= date_trunc('year', f.first_open_day)::date
    group by d.user_id
  ),
  hits as (
    select s.user_id, s.day, m.local_today
    from daily_steps s
    join members m on m.id = s.user_id
    where s.steps >= m.daily_goal
  ),
  streaks as (
    select t.user_id, count(*)::int as streak
    from (
      select h.user_id, h.day, h.local_today,
             h.day - (row_number() over (partition by h.user_id order by h.day))::int as grp
      from hits h
    ) t
    group by t.user_id, t.grp
    having max(t.day) >= max(t.local_today) - 1
  )
  select m.id, m.username, m.display_name, m.avatar_color, m.avatar_icon,
         m.flair_icon, m.flair_color, m.flair_glow, m.podium_character,
         c.total, c.active, c.r, p.r,
         coalesce(st.streak, 0), coalesce(md.gold, 0), coalesce(md.silver, 0), coalesce(md.bronze, 0)
  from members m
  join cur_ranked c on c.id = m.id
  join prev_ranked p on p.id = m.id
  left join streaks st on st.user_id = m.id
  left join medals md on md.user_id = m.id
  order by c.total desc, m.display_name;
$$;

-- ---------- 2. A group's medals, each with its day ----------

-- Every medal current members have won in the group (place 1 = gold), for the trophy cabinet to
-- tally by year, month or week.
create or replace function public.group_medal_days(gid uuid)
returns table (user_id uuid, day date, place int)
language sql stable security invoker set search_path = public as $$
  with members as (
    select m.user_id as id, (now() at time zone p.timezone)::date as local_today
    from group_members m
    join profiles p on p.id = m.user_id
    where m.group_id = gid
  ),
  final as (select min(local_today) as first_open_day from members)
  select d.user_id, d.day, d.place
  from final f
  cross join lateral group_day_places(gid, f.first_open_day) d
  join members m on m.id = d.user_id
  where d.place <= 3
$$;

-- ---------- 3. A player's medals per year ----------

create or replace function public.profile_medals(uid uuid)
returns table (year int, gold int, silver int, bronze int)
language sql stable security invoker set search_path = public as $$
  with group_final as (
    select gm.group_id, min((now() at time zone p.timezone)::date) as first_open_day
    from group_members gm
    join profiles p on p.id = gm.user_id
    where gm.group_id in (select g.group_id from group_members g where g.user_id = uid)
    group by gm.group_id
  )
  select extract(year from d.day)::int,
         count(*) filter (where d.place = 1)::int,
         count(*) filter (where d.place = 2)::int,
         count(*) filter (where d.place = 3)::int
  from group_final gf
  cross join lateral group_day_places(gf.group_id, gf.first_open_day) d
  where d.user_id = uid and d.place <= 3
  group by extract(year from d.day)
$$;

revoke execute on function public.group_medal_days(uuid) from public, anon;
revoke execute on function public.profile_medals(uuid) from public, anon;
grant execute on function public.group_medal_days(uuid) to authenticated;
grant execute on function public.profile_medals(uuid) to authenticated;

commit;
