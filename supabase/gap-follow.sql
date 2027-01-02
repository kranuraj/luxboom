-- The "Gap-up follow-through" scan for the Scans tab, seen by admins only (members = false). The scanner fills it.
-- Safe to run twice; it ends with 1.
insert into public.screeners (name, note, builtin, position, members)
values ('Gap-up follow-through', 'Waits after a 5%+ gap-up on heavy volume, then lists the next breakout. On trial.', 'gapfollow', 17, false)
on conflict (name) do nothing;
select count(*) from public.screeners where builtin = 'gapfollow';
