-- RS tab (LuxRS): relative strength readings for every stock, one row per stock per session for the
-- last 10 sessions, written by the scanner. Safe to run again.

create table if not exists public.rs_daily (
  exchange text not null check (exchange in ('NSE', 'BSE')),
  symbol text not null,
  day date not null,
  name text,
  -- LuxRS readings on that day.
  ts numeric,               -- Trend Score (smoothed), −100 to +100
  ms numeric,               -- Momentum Score, (RSI 14 − 50) × 2
  rs_nh boolean not null default false,       -- RS line at a new 52-week high
  rs_before boolean not null default false,   -- ... while price is not at a new 52-week high
  bg boolean not null default false,          -- bullish background (Trend Score above 20)
  bg_started boolean not null default false,  -- bullish background started that day
  trend_up boolean not null default false,    -- Trend Score crossed above 0
  strong_bull boolean not null default false, -- Trend Score crossed above 60
  -- Context on that day.
  close numeric,
  day_change numeric,       -- stock % change that day
  market_change numeric,    -- benchmark % change that day
  from_high52 numeric,      -- % from the 52-week high close
  rvol numeric,             -- volume ÷ the previous 21 sessions' average
  rsi numeric,
  ema_order text,           -- EMAs by value, highest first, e.g. '10,20,50,200'
  ltp numeric,              -- latest close (same on every row of a stock)
  scanned_at timestamptz not null default now(),
  primary key (exchange, symbol, day)
);
create index if not exists rs_daily_day on public.rs_daily (exchange, day desc);
create index if not exists rs_daily_nh on public.rs_daily (exchange, day desc) where rs_nh;
alter table public.rs_daily enable row level security;
-- Created only on a fresh database. Never replaced here, so re-running this file can't remove the
-- "show to members" switch that supabase/visibility.sql adds to this rule.
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'rs_daily' and policyname = 'members read rs') then
    create policy "members read rs" on public.rs_daily for select using (public.is_member());
  end if;
end $$;
revoke all on public.rs_daily from anon, authenticated;
grant select on public.rs_daily to authenticated;
grant all on public.rs_daily to service_role;

-- When each exchange's RS readings were last written, and against which benchmark.
create table if not exists public.rs_meta (
  exchange text primary key check (exchange in ('NSE', 'BSE')),
  updated_at timestamptz not null default now(),
  status text not null default 'provisional' check (status in ('provisional', 'confirmed')),
  benchmark text,
  benchmark_name text,
  as_of date
);
alter table public.rs_meta enable row level security;
-- Created only on a fresh database. Never replaced here, so re-running this file can't remove the
-- "show to members" switch that supabase/visibility.sql adds to this rule.
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'rs_meta' and policyname = 'members read rs meta') then
    create policy "members read rs meta" on public.rs_meta for select using (public.is_member());
  end if;
end $$;
revoke all on public.rs_meta from anon, authenticated;
grant select on public.rs_meta to authenticated;
grant all on public.rs_meta to service_role;

-- Settings: the RS benchmark (a Yahoo Finance index symbol and its name) and whether members see the tab.
alter table public.settings drop constraint if exists settings_known_keys;
alter table public.settings add constraint settings_known_keys
  check (key in ('lookback_days', 'exchanges', 'themes_visible', 'rs_benchmark', 'rs_visible'));
alter table public.settings drop constraint if exists settings_rs_benchmark_valid;
alter table public.settings add constraint settings_rs_benchmark_valid
  check (key <> 'rs_benchmark' or (jsonb_typeof(value) = 'object'
         and coalesce(value ->> 'symbol', '') ~ '^\^?[A-Za-z0-9._&-]{1,30}$'
         and char_length(coalesce(value ->> 'name', '')) between 1 and 40));
alter table public.settings drop constraint if exists settings_rs_visible_valid;
alter table public.settings add constraint settings_rs_visible_valid
  check (key <> 'rs_visible' or jsonb_typeof(value) = 'boolean');
insert into public.settings (key, value) values ('rs_benchmark', '{"symbol":"^CRSLDX","name":"Nifty 500"}') on conflict (key) do nothing;
insert into public.settings (key, value) values ('rs_visible', 'false') on conflict (key) do nothing;
