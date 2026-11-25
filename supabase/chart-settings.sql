-- Chart settings saved on each member's account (indicators, styles, tool order, cursor, chart type,
-- panel sizes…), so they see the same chart on every device. Each member reads and writes only their
-- own row. Safe to run again.
create table if not exists public.chart_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object' and pg_column_size(settings) <= 65536),
  updated_at timestamptz not null default now()
);
alter table public.chart_settings enable row level security;
drop policy if exists "members read own chart settings" on public.chart_settings;
create policy "members read own chart settings" on public.chart_settings for select
  using (user_id = auth.uid() and public.is_member());
drop policy if exists "members add own chart settings" on public.chart_settings;
create policy "members add own chart settings" on public.chart_settings for insert
  with check (user_id = auth.uid() and public.is_member());
drop policy if exists "members change own chart settings" on public.chart_settings;
create policy "members change own chart settings" on public.chart_settings for update
  using (user_id = auth.uid() and public.is_member()) with check (user_id = auth.uid() and public.is_member());
revoke all on public.chart_settings from anon, authenticated;
grant select, insert, update on public.chart_settings to authenticated;
grant all on public.chart_settings to service_role;
