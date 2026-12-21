-- More to buy where the shop was thin: accessories, toys, beds, party things, seasonal things and
-- buddies to save for. How each looks is in src/lib/world/pet.ts; the shop's list is src/lib/shop.ts.
-- Seasonal things are on sale for their season, so each season has two: snowman (Dec–Feb) with the
-- festive tree, eggs (Mar–Apr) with tulips, parasol (Jun–Aug) with sunflowers, leaves (Sep–Nov) with
-- pumpkins.
--
-- Run in the Supabase SQL editor after 030, BEFORE publishing the app update that shows them: until
-- then they're not for sale (the app only lists things with a price), so nothing breaks either way.

insert into public.shop_items (item, kind, treats, months) values
  -- Accessories: 20–30 treats.
  ('bell', 'keep', 20, null),
  ('medal', 'keep', 25, null),
  ('locket', 'keep', 30, null),
  -- Toys.
  ('tennis', 'keep', 25, null),
  ('duck', 'keep', 30, null),
  ('teddy', 'keep', 45, null),
  -- Beds.
  ('donut', 'keep', 40, null),
  ('royal', 'keep', 60, null),
  -- Party.
  ('balloons', 'keep', 40, null),
  ('streamers', 'keep', 35, null),
  ('star-garland', 'keep', 50, null),
  -- Seasonal, 40 like the others.
  ('snowman', 'keep', 40, '{12,1,2}'),
  ('eggs', 'keep', 40, '{3,4}'),
  ('parasol', 'keep', 40, '{6,7,8}'),
  ('leaves', 'keep', 40, '{9,10,11}'),
  -- Buddies to save for.
  ('tortoise', 'keep', 180, null),
  ('bunny', 'keep', 300, null)
on conflict (item) do update set treats = excluded.treats, months = excluded.months;
