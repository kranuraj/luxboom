-- Earnings dates for the chart's E markers: each stock's past results days and the next expected one
-- (written weekly by GitHub Actions → "Earnings dates", from Yahoo). Members-only, like chart candles.
-- Safe to run again.
create table if not exists public.earnings (
  exchange text not null check (exchange in ('NSE', 'BSE')),
  symbol text not null check (char_length(symbol) between 1 and 40),
  day date not null,
  upcoming boolean not null default false,  -- true: the next expected date (not yet confirmed)
  primary key (exchange, symbol, day)
);
alter table public.earnings enable row level security;
drop policy if exists "members read earnings" on public.earnings;
create policy "members read earnings" on public.earnings for select using (public.is_member());
revoke all on public.earnings from anon, authenticated;
grant select on public.earnings to authenticated;
grant all on public.earnings to service_role;
