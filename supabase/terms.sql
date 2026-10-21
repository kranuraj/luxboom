-- Terms of use acceptance. Safe to run again.
alter table public.profiles add column if not exists terms_version int;
alter table public.profiles add column if not exists terms_accepted_at timestamptz;

-- A member records that they agreed to a version of the terms, on their own row only.
create or replace function public.accept_terms(p_version int)
returns void language sql security definer set search_path = '' as $$
  update public.profiles set terms_version = p_version, terms_accepted_at = now() where id = auth.uid();
$$;
revoke all on function public.accept_terms(int) from public, anon;
grant execute on function public.accept_terms(int) to authenticated;
