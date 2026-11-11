-- Device limit and one active session per member. Admins are exempt. Safe to run again.
-- Each browser carries a random device id (cookie). A member may use at most 2 devices; a third is
-- refused at sign-in until the admin clears their devices. Signing in on one device signs the others out.

create table if not exists public.member_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  label text,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (user_id, device_id)
);
alter table public.member_devices enable row level security;
drop policy if exists "admins read devices" on public.member_devices;
create policy "admins read devices" on public.member_devices for select using (public.is_admin());
revoke all on public.member_devices from anon, authenticated;
grant select on public.member_devices to authenticated;

-- The one session a member may use. Empty until their next sign-in.
alter table public.profiles add column if not exists active_session uuid;

-- Called by the server (secret key) right after a password sign-in.
-- Returns 'ok', or 'device_limit' when this is a new device and the member already has p_limit.
create or replace function public.claim_session(p_user uuid, p_session uuid, p_device uuid, p_label text, p_limit int default 2)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean;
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
  update public.profiles set active_session = p_session where id = p_user;
  delete from auth.sessions where user_id = p_user and id <> p_session;
  return 'ok';
end $$;
revoke all on function public.claim_session(uuid, uuid, uuid, text, int) from public, anon, authenticated;
grant execute on function public.claim_session(uuid, uuid, uuid, text, int) to service_role;

-- Members only read data from their active session; an older one is cut off at once.
create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.is_admin
        or (p.status = 'approved'
            and (p.expires_at is null or p.expires_at >= (now() at time zone 'Asia/Kolkata')::date)
            and coalesce(p.terms_version, 0) >= coalesce((select max(d.version) from public.terms_documents d), 2)
            and (p.active_session is null or p.active_session::text = (auth.jwt() ->> 'session_id')))
      from public.profiles p where p.id = auth.uid()
  ), false);
$$;
