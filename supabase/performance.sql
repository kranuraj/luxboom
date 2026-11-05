-- Admin → Performance: how each strategy did afterwards (written by the scanner after each NSE scan).
-- Admins only. Run once in the Supabase SQL editor.

create table if not exists public.perf_feed (
  exchange text primary key,
  updated_at timestamptz not null default now(),
  data jsonb not null
);

alter table public.perf_feed enable row level security;
drop policy if exists "admins read performance" on public.perf_feed;
create policy "admins read performance" on public.perf_feed for select using (public.is_admin());
revoke all on public.perf_feed from anon;
revoke all on public.perf_feed from authenticated;
grant select on public.perf_feed to authenticated;
grant all on public.perf_feed to service_role;
