-- Trend Template tick (Minervini) on the RS tab, daily and weekly. Safe to run again.
alter table public.rs_daily add column if not exists tt boolean;
alter table public.rs_weekly add column if not exists tt boolean;
