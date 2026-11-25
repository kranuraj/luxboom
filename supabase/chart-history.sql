-- Chart page: each stock's whole price history (older than the chart's three years), stored once as
-- one file per stock and read only when a member scrolls back (scanner/chart_history.py). Same rule
-- as the chart candles: members while LuxChart is on, admins always. Safe to run again.

-- A private bucket (no public links); files are written by the scanner with the service key.
insert into storage.buckets (id, name, public, file_size_limit)
values ('chart-history', 'chart-history', false, 2097152)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists "members read chart history" on storage.objects;
create policy "members read chart history" on storage.objects for select to authenticated
  using (bucket_id = 'chart-history' and (public.is_admin() or (public.is_member() and public.luxchart_on())));

-- Stocks whose stored prices were restated (a split or bonus): their history file is rebuilt.
-- Written and read by the scanner only.
create table if not exists public.chart_history_stale (
  exchange text not null,
  symbol text not null,
  noted_at timestamptz not null default now(),
  primary key (exchange, symbol)
);
alter table public.chart_history_stale enable row level security;
revoke all on public.chart_history_stale from anon, authenticated;
grant all on public.chart_history_stale to service_role;
