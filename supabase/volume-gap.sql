-- "Highest volume + gap up" scan: opened above the day before's high on the highest volume in a quarter,
-- a year or ever, today or in the last 5 sessions. Adds it to the Scan tab (members too, like the other
-- scans); the scanner fills it. Safe to run twice.
insert into public.screeners (name, note, builtin, position)
values ('Highest volume + gap up', 'Opened above the previous day''s high on the highest volume in a quarter, a year or ever; today or in the last 5 sessions; price 20 or more', 'volgap', 9)
on conflict (name) do nothing;
