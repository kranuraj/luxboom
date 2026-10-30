-- The Themes and RS "show to members" switches, enforced by the database: while a switch is off,
-- only admins can read that tab's data, even straight from the API. Safe to run again.

-- True when a boolean setting is on (false if missing). Read with the owner's rights so RLS on
-- settings doesn't matter.
create or replace function public.setting_on(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select value = 'true'::jsonb from public.settings where key = p_key), false);
$$;
revoke all on function public.setting_on(text) from public, anon;
grant execute on function public.setting_on(text) to authenticated;

-- Themes tab data.
drop policy if exists "members read themes" on public.themes;
create policy "members read themes" on public.themes for select
  using (public.is_admin() or (public.is_member() and public.setting_on('themes_visible')));
drop policy if exists "members read theme feed" on public.theme_feed;
create policy "members read theme feed" on public.theme_feed for select
  using (public.is_admin() or (public.is_member() and public.setting_on('themes_visible')));
drop policy if exists "members read theme history" on public.theme_history;
create policy "members read theme history" on public.theme_history for select
  using (public.is_admin() or (public.is_member() and public.setting_on('themes_visible')));

-- RS tab data.
drop policy if exists "members read rs" on public.rs_daily;
create policy "members read rs" on public.rs_daily for select
  using (public.is_admin() or (public.is_member() and public.setting_on('rs_visible')));
drop policy if exists "members read rs meta" on public.rs_meta;
create policy "members read rs meta" on public.rs_meta for select
  using (public.is_admin() or (public.is_member() and public.setting_on('rs_visible')));
