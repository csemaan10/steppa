-- Steppa Wrapped: the year's rival.
--
-- wrapped_rival: across your groups, the person you most often finished right next to on a finished
-- day (any two places in a row, not only medals), how many times, and how many of those you were
-- the one ahead. Places are as everywhere else (group_day_places, 029): only those who walked,
-- from the day they joined, frozen once a day is settled.
--
-- The rest of Wrapped (steps, goal days, the pet, group journeys) is read with what the app already
-- has access to.
--
-- Run in the Supabase SQL editor after 032, BEFORE publishing the build with Wrapped. Without it
-- Wrapped leaves out the rival page. Safe to run again.

begin;

create or replace function public.wrapped_rival(y int)
returns table (user_id uuid, display_name text, podium_character jsonb, together int, ahead int)
language sql stable security invoker set search_path = public as $$
  with group_final as (
    -- Each of your groups, and its first open day: only days before it are finished.
    select gm.group_id, min((now() at time zone p.timezone)::date) as first_open_day
    from group_members gm
    join profiles p on p.id = gm.user_id
    where gm.group_id in (select g.group_id from group_members g where g.user_id = auth.uid())
    group by gm.group_id
  ),
  places as (
    select gf.group_id, d.user_id, d.day, d.place
    from group_final gf
    cross join lateral group_day_places(gf.group_id, gf.first_open_day) d
    where d.day between make_date(y, 1, 1) and make_date(y, 12, 31)
  ),
  pairs as (
    select o.user_id, me.place < o.place as ahead
    from places me
    join places o on o.group_id = me.group_id and o.day = me.day and o.user_id <> me.user_id
    where me.user_id = auth.uid() and abs(me.place - o.place) = 1
  )
  select p.id, p.display_name, p.podium_character,
         count(*)::int,
         count(*) filter (where pr.ahead)::int
  from pairs pr
  join profiles p on p.id = pr.user_id
  group by p.id, p.display_name, p.podium_character
  order by count(*) desc, count(*) filter (where pr.ahead) desc, p.display_name
  limit 1
$$;

revoke execute on function public.wrapped_rival(int) from public, anon;
grant execute on function public.wrapped_rival(int) to authenticated;

commit;
