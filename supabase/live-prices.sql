-- NSE prices every 15 minutes in market hours (owner's choice, 23 Dec 2026). One row holds the latest
-- price of every NSE stock: each refresh replaces it, so it never grows. Members only. The scans stay as
-- they are; the site only shows these prices while they are newer than the last scan.
-- Needs scan-trigger.sql first (its GitHub token starts this job too). Safe to run again.
create table if not exists public.live_prices (
  id smallint primary key default 1 check (id = 1),
  day date not null,
  as_of timestamptz not null,
  stocks int not null,
  -- {"RELIANCE": [last, change %, high, low, value traded in crore (main board only)], …}
  prices jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.live_prices enable row level security;
drop policy if exists "members read live prices" on public.live_prices;
create policy "members read live prices" on public.live_prices for select using (public.is_member());
revoke all on public.live_prices from anon, authenticated;
grant select on public.live_prices to authenticated;
grant all on public.live_prices to service_role;

-- Asks GitHub to run .github/workflows/live-prices.yml. Only the scheduler calls this.
create or replace function public.start_prices()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_token text;
begin
  -- Market holiday: nothing to fetch.
  if exists (select 1 from public.market_holidays where exchange = 'NSE' and day = (now() at time zone 'Asia/Kolkata')::date) then
    return;
  end if;
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'github_scan_token';
  if v_token is null then
    raise warning 'LuxBoom: add the github_scan_token secret in Vault (see supabase/scan-trigger.sql)';
    return;
  end if;
  perform net.http_post(
    url := 'https://api.github.com/repos/kranuraj/luxboom/actions/workflows/live-prices.yml/dispatches',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || v_token,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'luxboom-scheduler',
      'Content-Type', 'application/json'
    ),
    body := jsonb_build_object('ref', 'main')
  );
end;
$$;
revoke all on function public.start_prices() from public, anon, authenticated;

-- Every 15 minutes, 9:20 am to 3:35 pm IST, Monday to Friday (UTC = IST − 5:30).
select cron.schedule('luxboom-prices-open', '50 3 * * 1-5', $$select public.start_prices()$$);
select cron.schedule('luxboom-prices-day', '5,20,35,50 4-9 * * 1-5', $$select public.start_prices()$$);
select cron.schedule('luxboom-prices-close', '5 10 * * 1-5', $$select public.start_prices()$$);

-- Check: select jobname, schedule, active from cron.job where jobname like 'luxboom-prices-%';
-- To stop: select cron.unschedule(jobname) from cron.job where jobname like 'luxboom-prices-%';
