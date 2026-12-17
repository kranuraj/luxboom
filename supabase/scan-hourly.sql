-- Hourly scans while the market is open (owner's choice, 17 Dec 2026; the repo is public, so GitHub
-- minutes are free). Replaces the intraday slots in scan-trigger.sql and their backups in
-- scan-backup.sql. Each run scans every exchange that is switched on (slot 'always').
-- Needs scan-trigger.sql (start_scan) first. Safe to run again.

-- Old intraday slots and their 30-minute backups (the next hour's run now covers a miss).
do $$
declare j text;
begin
  foreach j in array array['luxboom-scan-0933', 'luxboom-scan-1133', 'luxboom-scan-1232', 'luxboom-scan-1333',
                           'luxboom-backup-0933', 'luxboom-backup-1133', 'luxboom-backup-1232', 'luxboom-backup-1333'] loop
    if exists (select 1 from cron.job where jobname = j) then perform cron.unschedule(j); end if;
  end loop;
end $$;

-- Every hour at :33 IST (data ready by the next :00), 9:33 am to 2:33 pm, Monday to Friday (UTC = IST − 5:30).
select cron.schedule('luxboom-hourly-0933', '3 4 * * 1-5', $$select public.start_scan('always')$$);  -- by 10:00 IST
select cron.schedule('luxboom-hourly-1033', '3 5 * * 1-5', $$select public.start_scan('always')$$);  -- by 11:00 IST
select cron.schedule('luxboom-hourly-1133', '3 6 * * 1-5', $$select public.start_scan('always')$$);  -- by 12:00 IST
select cron.schedule('luxboom-hourly-1233', '3 7 * * 1-5', $$select public.start_scan('always')$$);  -- by 13:00 IST
select cron.schedule('luxboom-hourly-1333', '3 8 * * 1-5', $$select public.start_scan('always')$$);  -- by 14:00 IST
select cron.schedule('luxboom-hourly-1433', '3 9 * * 1-5', $$select public.start_scan('always')$$);  -- by 15:00 IST
-- Unchanged: luxboom-scan-1615 (after the close), luxboom-scan-1933 (NSE official) and their backups.

-- Check: select jobname, schedule, active from cron.job where jobname like 'luxboom-%' order by jobname;
