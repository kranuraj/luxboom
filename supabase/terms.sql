-- Terms of use acceptance. Safe to run again.
alter table public.profiles add column if not exists terms_version int;
alter table public.profiles add column if not exists terms_accepted_at timestamptz;

