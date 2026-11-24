-- Device limit, enforced by the database too (security audit). Members still read from any live session,
-- as in login-fix.sql, so a fresh sign-in is never thrown out. The one change: when a member has more than
-- two live sessions, only the sessions claim_session registered (profiles.active_sessions) can read data.
-- So signing in again and again straight through the API, skipping the site's device check, no longer
-- gives extra readers. Admins are unaffected. Safe to run again.
create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.is_admin
        or (p.status = 'approved'
            and (p.expires_at is null or p.expires_at >= (now() at time zone 'Asia/Kolkata')::date)
            and coalesce(p.terms_version, 0) >= coalesce((select max(d.version) from public.terms_documents d), 2)
            and exists (
              select 1 from auth.sessions s
               where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
                 and s.user_id = p.id
            )
            and (
              nullif(auth.jwt() ->> 'session_id', '')::uuid = any(coalesce(p.active_sessions, '{}'::uuid[]))
              or (select count(*) from auth.sessions s2 where s2.user_id = p.id) <= 2
            ))
      from public.profiles p where p.id = auth.uid()
  ), false);
$$;
