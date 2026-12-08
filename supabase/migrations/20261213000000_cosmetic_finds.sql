-- Finds: cosmetics earned by active days (any day with real XP; not in a row). Like the other
-- progress items they are free and checked on the device; listed here so the catalog stays complete
-- (tests/db/points.test.mjs compares it with src/data/cosmetics.ts).
insert into public.shop_items (id, kind, name, unlock, price) values
  ('frame-waystone', 'frame', 'Waystone', 'progress', 0),
  ('fx-starlight', 'effect', 'Starlight', 'progress', 0),
  ('bg-tide', 'background', 'Low Tide', 'progress', 0),
  ('t-hundred', 'title', 'Hundred Days', 'progress', 0)
on conflict (id) do update set kind = excluded.kind, name = excluded.name, unlock = excluded.unlock, price = excluded.price, active = true;
