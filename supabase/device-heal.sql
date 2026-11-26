-- Device limit that heals itself (members were locked out by their own computer).
-- A device is known by a cookie. When the cookie is lost (cleared browsing data, a cleaner app, a new
-- browser profile, a browser update that wiped it), the same computer came back as a "new" device, used
-- up the second slot, and the next time was refused as a third device until the admin reset it.
-- Now, before refusing an unknown device, the database:
--   1. takes over a registered device with the same browser and system (version numbers ignored, so
--      "Chrome 158 on Windows" matches "Chrome 157 on Windows"): the member's own device, new cookie;
--   2. otherwise frees the slot of a device not used for 30 days.
-- Only a genuinely different device while both slots are in use is still refused. Still at most two
-- sessions at once (unchanged). Admins are exempt (unchanged). Safe to run again.
create or replace function public.claim_session(p_user uuid, p_session uuid, p_device uuid, p_label text, p_limit int default 2)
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
  elsif (select count(*) from public.member_devices d where d.user_id = p_user) < p_limit then
    insert into public.member_devices (user_id, device_id, label) values (p_user, p_device, left(p_label, 120));
  else
    -- 1. The same browser and system: this member's own device with a new cookie.
    select d.device_id into v_old from public.member_devices d
     where d.user_id = p_user and v_kind <> '' and lower(regexp_replace(coalesce(d.label, ''), '[0-9.]+', '', 'g')) = v_kind
     order by d.last_seen desc limit 1;
    -- 2. Otherwise a device not used for 30 days.
    if v_old is null then
      select d.device_id into v_old from public.member_devices d
       where d.user_id = p_user and d.last_seen < now() - interval '30 days'
       order by d.last_seen limit 1;
    end if;
    if v_old is null then
      return 'device_limit';
    end if;
    update public.member_devices set device_id = p_device, label = left(p_label, 120), last_seen = now()
     where user_id = p_user and device_id = v_old;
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

-- Members refused today: who they are and the devices on record (to check the fix after running it).
select p.username, d.label, d.first_seen, d.last_seen
  from public.member_devices d join public.profiles p on p.id = d.user_id
 where d.user_id in (select user_id from public.security_events where event = 'device_limit' and at > now() - interval '7 days')
 order by p.username, d.last_seen desc;
