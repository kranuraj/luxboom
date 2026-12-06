-- Splits and bonuses for the chart's S markers: each stock's full record back to its listing
-- (written weekly by GitHub Actions → "Splits and bonuses", from Yahoo). Members-only, like chart candles.
-- ratio: new shares for each old one (2 = a 2-for-1 split or a 1:1 bonus). Safe to run again.
create table if not exists public.splits (
  exchange text not null check (exchange in ('NSE', 'BSE')),
  symbol text not null check (char_length(symbol) between 1 and 40),
  day date not null,
  ratio numeric not null check (ratio > 0),
  primary key (exchange, symbol, day)
);
alter table public.splits enable row level security;
drop policy if exists "members read splits" on public.splits;
create policy "members read splits" on public.splits for select using (public.is_member());
revoke all on public.splits from anon, authenticated;
grant select on public.splits to authenticated;
grant all on public.splits to service_role;
