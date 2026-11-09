-- Weekly timeframe: Green Dots, GD Breakouts and RS readings on weekly candles, written by the scanner
-- next to the daily ones. Same columns and access rules as signals / rs_daily. Run once in the
-- Supabase SQL editor; safe to run again.

create table if not exists public.signals_weekly (like public.signals including all);
alter table public.signals_weekly enable row level security;
drop policy if exists "members read weekly signals" on public.signals_weekly;
create policy "members read weekly signals" on public.signals_weekly for select using (public.is_member());
revoke all on public.signals_weekly from anon, authenticated;
grant select on public.signals_weekly to authenticated;
grant all on public.signals_weekly to service_role;

create table if not exists public.rs_weekly (like public.rs_daily including all);
alter table public.rs_weekly enable row level security;
drop policy if exists "members read weekly rs" on public.rs_weekly;
create policy "members read weekly rs" on public.rs_weekly for select
  using (public.is_admin() or (public.is_member() and public.setting_on('rs_visible')));
revoke all on public.rs_weekly from anon, authenticated;
grant select on public.rs_weekly to authenticated;
grant all on public.rs_weekly to service_role;
