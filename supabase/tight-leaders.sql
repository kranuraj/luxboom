-- The "Tight leaders" scan for the Scans tab (members too, like the other scans). The scanner fills it.
-- Safe to run twice; it ends with 1.
insert into public.screeners (name, note, builtin, position)
values ('Tight leaders', 'Strong stocks in an uptrend, near their highs, whose daily swings have shrunk', 'tightlead', 14)
on conflict (name) do nothing;
select count(*) from public.screeners where builtin = 'tightlead';
