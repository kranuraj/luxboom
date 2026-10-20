-- Username + password logins created by the admin, with an optional expiry date. Safe to run again.
alter table public.profiles add column if not exists username text;
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles add constraint profiles_username_format
  check (username is null or username ~ '^[a-z0-9._]{3,20}$');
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
