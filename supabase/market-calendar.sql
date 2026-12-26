-- Results days and IPOs for Today (NSE's own lists), written twice a day by GitHub Actions →
-- "Results and IPOs". One row, replaced each time, so it never grows. Members only. Safe to run again.
create table if not exists public.market_calendar (
  id smallint primary key default 1 check (id = 1),
  as_of timestamptz not null,
  -- [[symbol, company, day, value traded in crore or null], …], the most traded first
  results jsonb not null,
  -- [{"s": symbol, "n": company, "sme": bool, "open", "close": day, "price": [low, high],
  --   "lists": day or null, "sure": true once NSE has given the listing day}, …]
  ipos jsonb not null
);
alter table public.market_calendar enable row level security;
drop policy if exists "members read market calendar" on public.market_calendar;
create policy "members read market calendar" on public.market_calendar for select using (public.is_member());
revoke all on public.market_calendar from anon, authenticated;
grant select on public.market_calendar to authenticated;
grant all on public.market_calendar to service_role;

-- Check: this answers 1.
select count(*) as ready from pg_tables where schemaname = 'public' and tablename = 'market_calendar';
