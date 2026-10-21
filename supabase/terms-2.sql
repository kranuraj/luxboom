-- Terms of use: published versions and the agreement log. Safe to run again.

-- Every published version of the terms. Anyone may read them; only the server key writes.
create table if not exists public.terms_documents (
  version int primary key,
  body text not null,
  created_at timestamptz not null default now(),
  created_by uuid
);
alter table public.terms_documents enable row level security;
drop policy if exists "anyone reads terms" on public.terms_documents;
create policy "anyone reads terms" on public.terms_documents for select using (true);
grant select on public.terms_documents to anon, authenticated;
grant all on public.terms_documents to service_role;

-- Evidence of every answer to the terms. Only admins can read it; only the server key adds to it;
-- nobody can change or remove an entry.
create table if not exists public.terms_acceptances (
  id bigint generated always as identity primary key,
  user_id uuid,
  action text not null check (action in ('accepted', 'declined')),
  version int not null,
  terms_sha256 text not null,
  accepted_at timestamptz not null default now(),
  client_time timestamptz,
  client_timezone text,
  read_to_end boolean,
  ip text,
  user_agent text,
  session_id text,
  username text,
  full_name text,
  email text
);
create index if not exists terms_acceptances_recent on public.terms_acceptances (accepted_at desc);
alter table public.terms_acceptances enable row level security;
drop policy if exists "admins read the terms log" on public.terms_acceptances;
create policy "admins read the terms log" on public.terms_acceptances for select using (public.is_admin());
grant select on public.terms_acceptances to authenticated;
grant select, insert on public.terms_acceptances to service_role;

create or replace function public.terms_log_is_permanent()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'The terms agreement log cannot be changed or deleted';
end;
$$;
drop trigger if exists terms_log_no_change on public.terms_acceptances;
create trigger terms_log_no_change before update or delete on public.terms_acceptances
  for each row execute function public.terms_log_is_permanent();
drop trigger if exists terms_log_no_truncate on public.terms_acceptances;
create trigger terms_log_no_truncate before truncate on public.terms_acceptances
  for each statement execute function public.terms_log_is_permanent();
