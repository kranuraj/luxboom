-- RS Rating (1–99, O'Neil style) on the RS tab, daily and weekly. Safe to run again.
alter table public.rs_daily add column if not exists rs_rating smallint;
alter table public.rs_weekly add column if not exists rs_rating smallint;
