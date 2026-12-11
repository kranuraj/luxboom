-- Stage 2 (admin only): stocks that entered Weinstein's Stage 2 in the last 8 weeks, stronger than the
-- index and not stretched. Adds it as a scan in the admin Scan tab; the scanner fills it. Safe to run twice.
insert into public.screeners (name, note, builtin, position)
values ('Stage 2', 'Weinstein Stage 2: new advance (8 weeks or less), above a rising 30-week average, RS above the index, within 25% of the average; none while Nifty is in Stage 4', 'stage2', 8)
on conflict (name) do nothing;
