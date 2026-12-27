-- Surveillance badge on the chart (ESM, ASM, GSM, insolvency, trade-to-trade), from NSE's daily
-- indicator file, refreshed by every NSE scan. Only stocks with something to say are stored.
-- Members only. Safe to run again.
create table if not exists public.surveillance (
  symbol text primary key,
  flags jsonb not null,
  as_of date not null,
  updated_at timestamptz not null default now()
);
alter table public.surveillance enable row level security;
drop policy if exists "members read surveillance" on public.surveillance;
create policy "members read surveillance" on public.surveillance for select using (public.is_member());
revoke all on public.surveillance from anon, authenticated;
grant select on public.surveillance to authenticated;
grant all on public.surveillance to service_role;
