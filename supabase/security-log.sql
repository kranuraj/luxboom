-- Security log and rate limiting: one append-only table of security events (failed password checks,
-- refused admin attempts, rate-limit hits, ...). Rate limits count recent rows per user and event.
-- Only admins can read it; only the server key writes. Safe to run again.
create table if not exists public.security_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  event text not null check (char_length(event) between 1 and 40),
  user_id uuid,
  username text,
  ip text,
  detail text check (detail is null or char_length(detail) <= 300)
);
create index if not exists security_events_recent on public.security_events (at desc);
create index if not exists security_events_limit on public.security_events (user_id, event, at desc);
alter table public.security_events enable row level security;
drop policy if exists "admins read security events" on public.security_events;
create policy "admins read security events" on public.security_events for select using (public.is_admin());
revoke all on public.security_events from anon, authenticated;
grant select on public.security_events to authenticated;
grant select, insert, delete on public.security_events to service_role;
