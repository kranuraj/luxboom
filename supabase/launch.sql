-- Launch hardening. Run after terms-2.sql. Safe to run again.

-- 1. The old "I agreed" shortcut skipped the agreement log. Agreement is now recorded only by the server.
drop function if exists public.accept_terms(int);

-- 2. Members who haven't agreed to the current terms can't read signals, even straight from the API.
create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.is_admin
        or (p.status = 'approved'
            and (p.expires_at is null or p.expires_at >= (now() at time zone 'Asia/Kolkata')::date)
            and coalesce(p.terms_version, 0) >= coalesce((select max(d.version) from public.terms_documents d), 2))
      from public.profiles p where p.id = auth.uid()
  ), false);
$$;

-- 3. Only approved members and admins can edit their details.
create or replace function public.complete_profile(p_name text, p_tradingview text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_username text;
begin
  select username into v_username from public.profiles
   where id = auth.uid() and (is_admin or status = 'approved');
  if not found then
    raise exception 'Not allowed';
  end if;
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

-- 4. The terms tables: read-only for everyone but the server key.
revoke all on public.terms_documents, public.terms_acceptances from anon, authenticated;
grant select on public.terms_documents to anon, authenticated;
grant select on public.terms_acceptances to authenticated;

-- Published versions stay: the log's fingerprints point at them.
create or replace function public.terms_versions_are_permanent()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Published terms cannot be changed or deleted; publish a new version instead';
end;
$$;
drop trigger if exists terms_documents_no_change on public.terms_documents;
create trigger terms_documents_no_change before update or delete on public.terms_documents
  for each row execute function public.terms_versions_are_permanent();
drop trigger if exists terms_documents_no_truncate on public.terms_documents;
create trigger terms_documents_no_truncate before truncate on public.terms_documents
  for each statement execute function public.terms_versions_are_permanent();

-- 5. The temporary-password flag lives only where the server sets it (app_metadata).
--    Copies the old flag across for logins made before that move.
update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
       || jsonb_build_object('temp_password', coalesce(raw_user_meta_data ->> 'temp_password', 'false') = 'true')
 where not (coalesce(raw_app_meta_data, '{}'::jsonb) ? 'temp_password');

-- 6. The terms log also records the "I'm 18 or older and I've read the Privacy notice" tick.
alter table public.terms_acceptances add column if not exists confirmed_adult boolean;
