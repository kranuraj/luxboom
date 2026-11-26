-- Sign-in is never refused (owner, 26 Nov 2026: lockouts were the biggest problem members had).
-- Up to 3 devices stay signed in at once. Signing in on a new device always works: when 3 are already
-- in use, the one used least recently is forgotten and signed out to make room. Sharing a login stays
-- impractical (each new sign-in pushes someone else out), and a member's own new phone, browser or
-- cleared cookies can no longer lock them out. Admins are unaffected. Safe to run again.
create or replace function public.claim_session(p_user uuid, p_session uuid, p_device uuid, p_label text, p_limit int default 3)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean;
  v_keep uuid[];
  v_kind text := lower(regexp_replace(coalesce(p_label, ''), '[0-9.]+', '', 'g'));
  v_old uuid;
begin
  select coalesce(p.is_admin, false) into v_admin from public.profiles p where p.id = p_user;
  if v_admin then return 'ok'; end if;
  if exists (select 1 from public.member_devices d where d.user_id = p_user and d.device_id = p_device) then
    update public.member_devices set last_seen = now(), label = left(p_label, 120)
      where user_id = p_user and device_id = p_device;
  else
    -- The same browser and system with a new cookie: it is that device, so it takes its slot back.
    select d.device_id into v_old from public.member_devices d
     where d.user_id = p_user and v_kind <> '' and lower(regexp_replace(coalesce(d.label, ''), '[0-9.]+', '', 'g')) = v_kind
     order by d.last_seen desc limit 1;
    if v_old is not null then
      update public.member_devices set device_id = p_device, label = left(p_label, 120), last_seen = now()
       where user_id = p_user and device_id = v_old;
    else
      -- A new device: make room by forgetting the least recently used ones, then add it.
      delete from public.member_devices
       where user_id = p_user and device_id in (
         select d.device_id from public.member_devices d where d.user_id = p_user
          order by d.last_seen desc offset greatest(p_limit - 1, 0));
      insert into public.member_devices (user_id, device_id, label) values (p_user, p_device, left(p_label, 120));
    end if;
  end if;
  -- This session plus the most recent others still signed in, up to the limit; older ones are signed out.
  select array[p_session] || coalesce((
    select array_agg(s) from (
      select s from unnest(coalesce(p.active_sessions, '{}'::uuid[])) with ordinality as t(s, n)
       where s <> p_session and exists (select 1 from auth.sessions a where a.id = s)
       order by n
       limit greatest(p_limit - 1, 0)
    ) x
  ), '{}'::uuid[])
    into v_keep
    from public.profiles p where p.id = p_user;
  update public.profiles set active_sessions = v_keep, active_session = p_session where id = p_user;
  delete from auth.sessions where user_id = p_user and not (id = any(v_keep));
  return 'ok';
end $$;
revoke all on function public.claim_session(uuid, uuid, uuid, text, int) from public, anon, authenticated;
grant execute on function public.claim_session(uuid, uuid, uuid, text, int) to service_role;

-- Members only read data from one of their signed-in sessions (up to 3), as before.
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
              or (select count(*) from auth.sessions s2 where s2.user_id = p.id) <= 3
            ))
      from public.profiles p where p.id = auth.uid()
  ), false);
$$;
