-- Chart page: daily candles for every stock (written by the scanner) and each member's own drawings.
-- Safe to run again.

-- Candles, one row per stock per calendar quarter, so a scan rewrites only the current quarter (and an
-- older one only when a split or bonus restates it). Exactly the prices the scan uses: NSE's daily files
-- (split / bonus adjusted) with today's candle from Yahoo; BSE stocks from Yahoo, only those that appear
-- on a tab. The benchmark index is stored under exchange 'INDEX'.
create table if not exists public.chart_candles (
  exchange text not null check (exchange in ('NSE', 'BSE', 'INDEX')),
  symbol text not null check (char_length(symbol) between 1 and 40),
  period int not null,          -- year * 10 + quarter, e.g. 20264
  days int[] not null,          -- days since 1970-01-01
  open float8[] not null,
  high float8[] not null,
  low float8[] not null,
  close float8[] not null,
  volume float8[] not null,
  hash text not null,           -- lets the scanner skip quarters that haven't changed
  updated_at timestamptz not null default now(),
  primary key (exchange, symbol, period)
);
alter table public.chart_candles enable row level security;
drop policy if exists "members read chart candles" on public.chart_candles;
create policy "members read chart candles" on public.chart_candles for select using (public.is_member());
revoke all on public.chart_candles from anon, authenticated;
grant select on public.chart_candles to authenticated;
grant all on public.chart_candles to service_role;

-- The scan's window (first day of its three-year history) and benchmark, per exchange, so the chart
-- computes on exactly the same candles.
create table if not exists public.chart_meta (
  exchange text primary key check (exchange in ('NSE', 'BSE')),
  window_start date not null,
  benchmark text,
  updated_at timestamptz not null default now()
);
alter table public.chart_meta enable row level security;
drop policy if exists "members read chart meta" on public.chart_meta;
create policy "members read chart meta" on public.chart_meta for select using (public.is_member());
revoke all on public.chart_meta from anon, authenticated;
grant select on public.chart_meta to authenticated;
grant all on public.chart_meta to service_role;

-- Drawings: each member's own, per stock. Nobody else (admins included) can read them.
create table if not exists public.chart_drawings (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exchange text not null check (exchange in ('NSE', 'BSE')),
  symbol text not null check (char_length(symbol) between 1 and 40),
  drawings jsonb not null default '[]'::jsonb
    check (jsonb_typeof(drawings) = 'array' and jsonb_array_length(drawings) <= 200 and pg_column_size(drawings) <= 65536),
  updated_at timestamptz not null default now(),
  primary key (user_id, exchange, symbol)
);
alter table public.chart_drawings enable row level security;
drop policy if exists "members read own drawings" on public.chart_drawings;
create policy "members read own drawings" on public.chart_drawings for select
  using (user_id = auth.uid() and public.is_member());
drop policy if exists "members add own drawings" on public.chart_drawings;
create policy "members add own drawings" on public.chart_drawings for insert
  with check (user_id = auth.uid() and public.is_member());
drop policy if exists "members change own drawings" on public.chart_drawings;
create policy "members change own drawings" on public.chart_drawings for update
  using (user_id = auth.uid() and public.is_member()) with check (user_id = auth.uid() and public.is_member());
drop policy if exists "members delete own drawings" on public.chart_drawings;
create policy "members delete own drawings" on public.chart_drawings for delete
  using (user_id = auth.uid() and public.is_member());
revoke all on public.chart_drawings from anon, authenticated;
grant select, insert, update, delete on public.chart_drawings to authenticated;
grant all on public.chart_drawings to service_role;

-- A member can save at most 300 stocks' drawings.
create or replace function public.chart_drawings_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.chart_drawings where user_id = new.user_id) >= 300 then
    raise exception 'Drawing limit reached (300 stocks). Clear drawings on a stock you no longer follow.';
  end if;
  return new;
end $$;
drop trigger if exists chart_drawings_limit on public.chart_drawings;
create trigger chart_drawings_limit before insert on public.chart_drawings
  for each row execute function public.chart_drawings_limit();

-- Size check (run any time): select pg_size_pretty(pg_total_relation_size('public.chart_candles'));
