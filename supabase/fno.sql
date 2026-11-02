-- FnO filter: NSE stocks with futures & options, refreshed from NSE's F&O list by every NSE scan.
-- Safe to run again.
create table if not exists public.fno_stocks (
  symbol text primary key,
  updated_at timestamptz not null default now()
);
alter table public.fno_stocks enable row level security;
drop policy if exists "members read fno" on public.fno_stocks;
create policy "members read fno" on public.fno_stocks for select using (public.is_member());
revoke all on public.fno_stocks from anon, authenticated;
grant select on public.fno_stocks to authenticated;
grant all on public.fno_stocks to service_role;
