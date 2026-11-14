-- Members may be signed in on two devices at once (say, the phone app and a computer). Admins are exempt.
-- Signing in on a third session signs out the oldest. Safe to run again.

alter table public.profiles add column if not exists active_sessions uuid[];
-- Carry over the single session saved so far.
update public.profiles
   set active_sessions = array[active_session]
 where active_session is not null and active_sessions is null;

create or replace function public.claim_session(p_user uuid, p_session uuid, p_device uuid, p_label text, p_limit int default 2)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean;
  v_keep uuid[];
begin
  select coalesce(p.is_admin, false) into v_admin from public.profiles p where p.id = p_user;
  if v_admin then return 'ok'; end if;
  if exists (select 1 from public.member_devices d where d.user_id = p_user and d.device_id = p_device) then
    update public.member_devices set last_seen = now(), label = left(p_label, 120)
      where user_id = p_user and device_id = p_device;
  else
    if (select count(*) from public.member_devices d where d.user_id = p_user) >= p_limit then
      return 'device_limit';
    end if;
    insert into public.member_devices (user_id, device_id, label) values (p_user, p_device, left(p_label, 120));
  end if;
  -- This session plus the most recent other one that is still signed in; anything older is signed out.
  select array[p_session] || coalesce((
    select array_agg(s) from (
      select s from unnest(coalesce(p.active_sessions, '{}'::uuid[])) with ordinality as t(s, n)
       where s <> p_session and exists (select 1 from auth.sessions a where a.id = s)
       order by n
       limit 1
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

-- Members only read data from one of their two active sessions.
create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.is_admin
        or (p.status = 'approved'
            and (p.expires_at is null or p.expires_at >= (now() at time zone 'Asia/Kolkata')::date)
            and coalesce(p.terms_version, 0) >= coalesce((select max(d.version) from public.terms_documents d), 2)
            and (coalesce(cardinality(p.active_sessions), 0) = 0
                 or (auth.jwt() ->> 'session_id')::uuid = any(p.active_sessions)))
      from public.profiles p where p.id = auth.uid()
  ), false);
$$;
