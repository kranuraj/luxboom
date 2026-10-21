-- Security round 2. Safe to run again.

-- 1. Sign a person out everywhere (or everywhere but one session). Only the server key may call it.
create or replace function public.end_sessions(p_user uuid, p_keep uuid default null)
returns void language sql security definer set search_path = '' as $$
  delete from auth.sessions where user_id = p_user and (p_keep is null or id <> p_keep);
$$;
revoke all on function public.end_sessions(uuid, uuid) from public, anon, authenticated;
grant execute on function public.end_sessions(uuid, uuid) to service_role;

-- 2. Only logins made by the admin are approved. Anyone who signs themselves up through the
--    public API lands in Removed, so they can't be approved by mistake from the Waiting list.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, status)
  values (
    new.id,
    new.email,
    case when coalesce(new.raw_app_meta_data ->> 'created_by_admin', '') = 'true' then 'approved' else 'removed' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- 3. TradingView usernames: letters, numbers, dots, dashes, underscores (new and changed rows).
alter table public.profiles drop constraint if exists profiles_tv_format;
alter table public.profiles add constraint profiles_tv_format
  check (tradingview_username is null or tradingview_username ~ '^[A-Za-z0-9_.-]{2,40}$') not valid;

-- 4. Signed-in users get exactly the table rights the app needs; the row rules still decide which rows.
revoke all on public.profiles, public.settings, public.signals, public.feed_meta from authenticated;
grant select on public.profiles, public.settings, public.signals, public.feed_meta to authenticated;
grant update (status) on public.profiles to authenticated;
grant insert, update on public.settings to authenticated;

-- 5. Helper functions resolve nothing through the search path.
alter function public.is_admin() set search_path = '';
alter function public.is_member() set search_path = '';
alter function public.complete_profile(text, text) set search_path = '';
