-- The scan's backup, inside Supabase (replaces GitHub's own timer, which fired hours late and cost a
-- GitHub run even when there was nothing to do). About 30 minutes after each slot, Supabase checks
-- whether that slot's scan updated the data; only if it didn't does it ask GitHub to scan. Nothing runs
-- on weekends, market holidays, or for slots that don't apply to the exchanges switched on.
-- Needs supabase/scan-trigger.sql (start_scan and its GitHub token) first. Safe to run again.

create or replace function public.scan_backup(p_slot text, p_since time)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_start timestamptz := ((now() at time zone 'Asia/Kolkata')::date + p_since - interval '10 minutes') at time zone 'Asia/Kolkata';
  v_on text[];
  v_want text[];
  v_closed int := 0;
begin
  if extract(isodow from v_today) > 5 then return; end if;
  select coalesce(array(select jsonb_array_elements_text(s.value)), '{}') into v_on from public.settings s where s.key = 'exchanges';
  if v_on is null or cardinality(v_on) = 0 then v_on := array['NSE', 'BSE']; end if;
  -- Which exchanges this slot scans (scanner/plan.py decides the same way).
  v_want := case p_slot
    when 'single' then case when cardinality(v_on) = 1 then v_on else '{}' end
    when 'both' then case when cardinality(v_on) = 2 then v_on else '{}' end
    when 'official' then case when 'NSE' = any(v_on) then array['NSE'] else '{}' end
    else v_on end;
  if cardinality(v_want) = 0 then return; end if;
  begin
    select count(*) into v_closed from public.market_holidays h where h.day = v_today and h.exchange = any(v_want);
  exception when undefined_table then v_closed := 0;
  end;
  if v_closed >= cardinality(v_want) then return; end if;
  -- Missed: an exchange this slot scans wasn't updated since the slot's time.
  if exists (
    select 1 from unnest(v_want) w(ex)
    left join public.feed_meta f on f.exchange = w.ex
    where f.updated_at is null or f.updated_at < v_start
  ) then
    perform public.start_scan(p_slot);
  end if;
end $$;
revoke all on function public.scan_backup(text, time) from public, anon, authenticated;

-- 30 minutes after each slot (UTC; IST − 5:30), Monday to Friday. Keep in step with scan-trigger.sql.
select cron.schedule('luxboom-backup-0933', '33 4 * * 1-5',  $$select public.scan_backup('single', '09:33')$$);
select cron.schedule('luxboom-backup-1133', '33 6 * * 1-5',  $$select public.scan_backup('single', '11:33')$$);
select cron.schedule('luxboom-backup-1232', '2 8 * * 1-5',   $$select public.scan_backup('both', '12:32')$$);
select cron.schedule('luxboom-backup-1333', '3 9 * * 1-5',   $$select public.scan_backup('single', '13:33')$$);
select cron.schedule('luxboom-backup-1615', '15 11 * * 1-5', $$select public.scan_backup('always', '16:15')$$);
select cron.schedule('luxboom-backup-1933', '3 15 * * 1-5',  $$select public.scan_backup('official', '19:33')$$);

-- Check: select jobname, schedule, active from cron.job where jobname like 'luxboom-%' order by jobname;
