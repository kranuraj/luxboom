-- RT (retest) tab: GD Breakouts whose price came back to the 10 / 20 EMA in the last 15 sessions (weeks
-- for retests_weekly), written by the scanner. Members read them, like signals. Run once in the Supabase
-- SQL editor; safe to run again.

create table if not exists public.retests (
  exchange text not null check (exchange in ('NSE', 'BSE')),
  symbol text not null,
  name text,
  breakout_date date not null,
  dot_date date,
  touch_date date,           -- the latest retest candle
  status text not null check (status in ('retesting', 'bounced')),
  bounce_date date,          -- first close above the retest candle's high
  ema int,                   -- 10 or 20: the EMA the retest reached (20 when both)
  trigger numeric,           -- the price to close above (retest high, or the breakout candle's high when inside)
  stop numeric,              -- the GD candle's low
  risk_pct numeric,          -- stop vs the latest close, %
  dist10 numeric,            -- latest close vs the 10 / 20 EMA, %
  dist20 numeric,
  inside_count int not null default 0,   -- candles since the breakout, all inside the breakout candle
  inside_bar boolean not null default false, -- the latest candle is inside the one before
  close numeric,
  rsi numeric,
  rvol numeric,
  ema_order text,
  scanned_at timestamptz,
  primary key (exchange, symbol, breakout_date)
);
alter table public.retests enable row level security;
drop policy if exists "members read retests" on public.retests;
create policy "members read retests" on public.retests for select using (public.is_member());
revoke all on public.retests from anon, authenticated;
grant select on public.retests to authenticated;
grant all on public.retests to service_role;

create table if not exists public.retests_weekly (like public.retests including all);
alter table public.retests_weekly enable row level security;
drop policy if exists "members read weekly retests" on public.retests_weekly;
create policy "members read weekly retests" on public.retests_weekly for select using (public.is_member());
revoke all on public.retests_weekly from anon, authenticated;
grant select on public.retests_weekly to authenticated;
grant all on public.retests_weekly to service_role;
