-- LuxLead (admin only, being validated): a leader breaking out. Adds it as a scan in the admin Scan tab;
-- the scanner fills it after each NSE scan. Members can't see scans. Safe to run twice.
insert into public.screeners (name, note, builtin, position)
values ('LuxLead', 'Leader breakout: healthy market, near 52W high with RS near its high, tight base, breakout on volume (being validated)', 'luxlead', 7)
on conflict (name) do nothing;
