-- Starts the scanner on time from Supabase. GitHub's own schedule often runs hours late or skips
-- runs, so Supabase's scheduler (pg_cron) asks GitHub to start the scan at each slot instead.
-- Safe to run again.
--
-- Before running this, store a GitHub token in Supabase Vault (once). Use a fine-grained token
-- that can only start workflows in kranuraj/luxboom (Repository access: only luxboom;
-- Permissions: Actions = Read and write). In the SQL Editor run, with your token pasted in:
--
--   select vault.create_secret('PASTE_THE_TOKEN_HERE', 'github_scan_token', 'Starts the LuxBoom scan');
--
-- To replace it later:  select vault.update_secret(
--   (select id from vault.secrets where name = 'github_scan_token'), 'NEW_TOKEN_HERE');

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Asks GitHub to run .github/workflows/scan.yml for one slot. Only the scheduler calls this.
create or replace function public.start_scan(p_slot text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_token text;
begin
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'github_scan_token';
  if v_token is null then
    raise warning 'LuxBoom: add the github_scan_token secret in Vault (see supabase/scan-trigger.sql)';
    return;
  end if;
  perform net.http_post(
    url := 'https://api.github.com/repos/kranuraj/luxboom/actions/workflows/scan.yml/dispatches',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || v_token,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'luxboom-scheduler',
      'Content-Type', 'application/json'
    ),
    body := jsonb_build_object('ref', 'main', 'inputs', jsonb_build_object('slot', p_slot, 'automatic', 'true'))
  );
end;
$$;
revoke all on function public.start_scan(text) from public, anon, authenticated;

-- The intraday slots below are replaced by scan-hourly.sql (17 Dec 2026).
-- The slots, in UTC (IST − 5:30), Monday to Friday. Keep in step with scan.yml, plan.py and lib/schedule.ts.
select cron.schedule('luxboom-scan-0933', '3 4 * * 1-5',  $$select public.start_scan('single')$$);  -- by 10:00 IST
select cron.schedule('luxboom-scan-1133', '3 6 * * 1-5',  $$select public.start_scan('single')$$);  -- by 12:00 IST
select cron.schedule('luxboom-scan-1232', '2 7 * * 1-5',  $$select public.start_scan('both')$$);    -- by 13:00 IST
select cron.schedule('luxboom-scan-1333', '3 8 * * 1-5',  $$select public.start_scan('single')$$);  -- by 14:00 IST
select cron.schedule('luxboom-scan-1615', '45 10 * * 1-5', $$select public.start_scan('always')$$); -- by 16:45 IST
select cron.schedule('luxboom-scan-1933', '3 14 * * 1-5',  $$select public.start_scan('official')$$); -- NSE official prices

-- Check: the five jobs, and (after a slot passes) whether GitHub accepted the request (status 204).
--   select jobname, schedule, active from cron.job where jobname like 'luxboom-scan-%';
--   select status_code, created from net._http_response order by created desc limit 5;
