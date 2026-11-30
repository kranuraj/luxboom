-- "70+" filter on every screener tab: a flag for stocks whose RSI (14) closed above 70 for the first
-- time on the row's day (yesterday it was 70 or below), the same as the chart's Momentum mark.
-- The scanner fills it from the next scan. Safe to run again.
alter table public.signals         add column if not exists rsi70 boolean not null default false;
alter table public.signals_weekly  add column if not exists rsi70 boolean not null default false;
alter table public.retests         add column if not exists rsi70 boolean not null default false;
alter table public.retests_weekly  add column if not exists rsi70 boolean not null default false;
alter table public.rs_daily        add column if not exists rsi70 boolean not null default false;
alter table public.rs_weekly       add column if not exists rsi70 boolean not null default false;
