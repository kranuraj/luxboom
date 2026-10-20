-- Username + password logins created by the admin. Safe to run again.
alter table public.profiles add column if not exists username text;
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles add constraint profiles_username_format
  check (username is null or username ~ '^[a-z0-9._]{3,20}$');
create unique index if not exists profiles_username_key on public.profiles (username);
