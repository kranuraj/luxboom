-- Username + password logins created by the admin, with an optional expiry date. Safe to run again.
-- The username is also the member's TradingView username.
alter table public.profiles add column if not exists username text;
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles add constraint profiles_username_format
  check (username is null or username ~ '^[a-z0-9._-]{2,40}$');
create unique index if not exists profiles_username_key on public.profiles (username);

-- Last day of access (India time). Empty means no expiry.
alter table public.profiles add column if not exists expires_at date;

-- Members past their expiry date can't read anything.
create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select is_admin
        or (status = 'approved' and (expires_at is null or expires_at >= (now() at time zone 'Asia/Kolkata')::date))
      from public.profiles where id = auth.uid()
  ), false);
$$;

-- Name is optional. Members with a username keep it as their TradingView username.
create or replace function public.complete_profile(p_name text, p_tradingview text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_username text;
begin
  select username into v_username from public.profiles where id = auth.uid();
  if v_username is null and coalesce(trim(p_tradingview), '') = '' then
    raise exception 'TradingView username is required';
  end if;
  update public.profiles
     set full_name = nullif(left(trim(coalesce(p_name, '')), 80), ''),
         tradingview_username = coalesce(v_username, left(trim(p_tradingview), 40))
   where id = auth.uid();
end;
$$;
revoke all on function public.complete_profile(text, text) from public, anon;
grant execute on function public.complete_profile(text, text) to authenticated;
