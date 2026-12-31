-- The "Monthly momentum" scan for the Scans tab, seen by admins only (members = false). The scanner fills it.
-- Safe to run twice; it ends with 1.
insert into public.screeners (name, note, builtin, position, members)
values ('Monthly momentum', 'The 20 strongest stocks, changed once a month. On trial.', 'momentum20', 17, false)
on conflict (name) do nothing;
select count(*) from public.screeners where builtin = 'momentum20';
