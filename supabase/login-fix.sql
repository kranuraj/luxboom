-- Sign-in fix: a session is only treated as signed out when Supabase has actually ended it.
-- (Signing in on a third session deletes the oldest one in claim_session; that deletion is the signal.)
-- No list to fall out of step and no timing window, so a fresh sign-in can never be thrown out. Safe to run again.

-- Is the caller's own session still alive? Used by the site to send ended sessions to the login page.
create or replace function public.session_alive()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
     where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
       and s.user_id = auth.uid()
  );
$$;
revoke all on function public.session_alive() from public, anon;
grant execute on function public.session_alive() to authenticated;

-- Members read data from any session that's still alive (at most two, kept by claim_session). Admins always.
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
            ))
      from public.profiles p where p.id = auth.uid()
  ), false);
$$;
