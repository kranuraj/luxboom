-- Circuit chip on the chart: each NSE stock's price band (2, 5, 10 or 20 %), from NSE's daily
-- security list, refreshed by every NSE scan. F&O and other "No Band" stocks aren't stored. Members only.
-- Safe to run again.
create table if not exists public.price_bands (
  symbol text primary key,
  band numeric not null,
  updated_at timestamptz not null default now()
);
alter table public.price_bands enable row level security;
drop policy if exists "members read price bands" on public.price_bands;
create policy "members read price bands" on public.price_bands for select using (public.is_member());
revoke all on public.price_bands from anon, authenticated;
grant select on public.price_bands to authenticated;
grant all on public.price_bands to service_role;
