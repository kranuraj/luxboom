-- Admin → Settings → Charts: which chart a stock name opens for members (LuxChart, TradingView or a
-- choice of both). Enforced by the database too: while LuxChart is switched off, members can't read
-- chart candles even straight from the API. Admins always can. Safe to run again.

-- True unless the admin has switched LuxChart off (missing setting = both on).
create or replace function public.luxchart_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select value ? 'lux' from public.settings where key = 'chart_links'), true);
$$;
revoke all on function public.luxchart_on() from public, anon;
grant execute on function public.luxchart_on() to authenticated;

drop policy if exists "members read chart candles" on public.chart_candles;
create policy "members read chart candles" on public.chart_candles for select
  using (public.is_admin() or (public.is_member() and public.luxchart_on()));
drop policy if exists "members read chart meta" on public.chart_meta;
create policy "members read chart meta" on public.chart_meta for select
  using (public.is_admin() or (public.is_member() and public.luxchart_on()));
