-- The "Double bottom" scan for the Scans tab, seen by admins only (members = false). The scanner fills it.
-- Safe to run twice; it ends with 1.
insert into public.screeners (name, note, builtin, position, members)
values ('Double bottom', 'W-shaped base breaking out on volume: strong stocks, rising market. On trial.', 'doublebottom', 16, false)
on conflict (name) do nothing;
select count(*) from public.screeners where builtin = 'doublebottom';
