-- Market holidays (NSE's trading-holiday list, also used for BSE), fetched once a year by
-- .github/workflows/holidays.yml. Scheduled scans skip these days and the site shows the latest data.
-- Run once in the Supabase SQL editor; safe to run again.

create table if not exists public.market_holidays (
  day date not null,
  exchange text not null check (exchange in ('NSE', 'BSE')),
  name text,
  updated_at timestamptz not null default now(),
  primary key (day, exchange)
);
alter table public.market_holidays enable row level security;
drop policy if exists "members read holidays" on public.market_holidays;
create policy "members read holidays" on public.market_holidays for select using (public.is_member());
revoke all on public.market_holidays from anon, authenticated;
grant select on public.market_holidays to authenticated;
grant all on public.market_holidays to service_role;
