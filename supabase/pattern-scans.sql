-- Four pattern scans for the Scans tab (members too, like the other scans): upside reversal, oops reversal,
-- 10/20/50 reclaim and 3 weeks tight. The scanner fills them. Safe to run twice; it ends with 4.
insert into public.screeners (name, note, builtin, position)
values
  ('Upside reversal', 'Went under the previous low, then closed up in the top 40% of the day on at least average volume; above the 50 EMA; today or the 2 sessions before', 'upside', 10),
  ('Oops reversal', 'Opened under the previous low, then closed back above it in the upper half of the day; above the 50 EMA; today or the 2 sessions before', 'oops', 11),
  ('10/20/50 reclaim', 'Closed above its 10, 20 and 50 EMA in one day, having closed below all three the day before; today or the 2 sessions before', 'reclaim', 12),
  ('3 weeks tight', 'Three weekly closes in a row, each within 1.5% of the one before, after a rise of 20% or more', 'tight3', 13)
on conflict (name) do nothing;
select count(*) from public.screeners where builtin in ('upside', 'oops', 'reclaim', 'tight3');
