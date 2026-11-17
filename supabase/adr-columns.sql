-- ADR % on the RS and RT tabs (daily and weekly). Safe to run again.
alter table public.rs_daily add column if not exists adr_pct numeric;
alter table public.rs_weekly add column if not exists adr_pct numeric;
alter table public.retests add column if not exists adr_pct numeric;
alter table public.retests_weekly add column if not exists adr_pct numeric;
