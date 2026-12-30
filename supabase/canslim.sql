-- The "CAN SLIM" scan (William O'Neil) for the Scans tab (members too, like the other scans). The scanner fills it.
-- Safe to run twice; it ends with 1.
insert into public.screeners (name, note, builtin, position)
values ('CAN SLIM', 'William O''Neil: profits up 25% or more, near the high, strong, in a rising market', 'canslim', 15)
on conflict (name) do nothing;
select count(*) from public.screeners where builtin = 'canslim';
