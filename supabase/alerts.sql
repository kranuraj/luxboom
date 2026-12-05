-- Alerts (TradingView-style): each member's own price alerts and their log. The scan checks them after
-- each run (scanner/alerts.py) and writes a log entry when one fires; the site shows it as a pop-up
-- and in the Alerts panel. Members read and change only their own; 50 active alerts each (a watch list
-- alert counts as one); admins unlimited. Log entries are deleted after 90 days. Safe to run again.
create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- 'stock': one stock; 'watchlist': every stock on the member's watch list.
  scope text not null default 'stock' check (scope in ('stock', 'watchlist')),
  exchange text check (exchange in ('NSE', 'BSE')),
  symbol text check (char_length(symbol) between 1 and 40),
  -- crossing, crossing_up, crossing_down, greater, less, entering, exiting, inside, outside,
  -- moving_up, moving_down, moving_up_pct, moving_down_pct
  condition text not null check (condition in ('crossing', 'crossing_up', 'crossing_down', 'greater', 'less',
    'entering', 'exiting', 'inside', 'outside', 'moving_up', 'moving_down', 'moving_up_pct', 'moving_down_pct')),
  -- What the price is compared with: {"type":"value","value":123.4}, a drawn line
  -- {"type":"line","t1":ms,"v1":..,"t2":ms,"v2":..}, an EMA {"type":"ema","period":50}, a channel
  -- {"type":"channel","upper":{…},"lower":{…}}, or for "moving" {"amount":5,"bars":3}.
  target jsonb not null check (octet_length(target::text) < 2000),
  -- 'once': fires once, then stops; 'daily': at most once a day (TradingView's once per bar).
  trigger text not null default 'once' check (trigger in ('once', 'daily')),
  expires_at timestamptz,
  message text check (char_length(message) <= 500),
  -- Which drawing it follows (moved with it), if any.
  drawing_key text check (char_length(drawing_key) <= 80),
  active boolean not null default true,
  last_price numeric,
  last_fired date,
  created_at timestamptz not null default now(),
  check ((scope = 'stock' and exchange is not null and symbol is not null) or (scope = 'watchlist' and symbol is null))
);
create index if not exists alerts_user_idx on public.alerts (user_id, created_at desc);
create index if not exists alerts_active_idx on public.alerts (active) where active;

create table if not exists public.alert_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  alert_id uuid references public.alerts (id) on delete set null,
  exchange text not null,
  symbol text not null,
  message text not null check (char_length(message) <= 600),
  price numeric,
  fired_at timestamptz not null default now(),
  seen boolean not null default false
);
create index if not exists alert_log_user_idx on public.alert_log (user_id, fired_at desc);

-- 50 active alerts per member, checked in the database (not just the page).
create or replace function public.alert_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not new.active or public.is_admin() then
    return new;
  end if;
  if (select count(*) from public.alerts a where a.user_id = new.user_id and a.active and a.id <> new.id) >= 50 then
    raise exception 'Alert limit reached (50 active alerts)';
  end if;
  return new;
end;
$$;
revoke all on function public.alert_limit() from public, anon, authenticated;
drop trigger if exists alerts_limit on public.alerts;
create trigger alerts_limit before insert or update of active on public.alerts for each row execute function public.alert_limit();

alter table public.alerts enable row level security;
alter table public.alert_log enable row level security;
drop policy if exists "members own alerts" on public.alerts;
create policy "members own alerts" on public.alerts for all
  using (user_id = auth.uid() and public.is_member())
  with check (user_id = auth.uid() and public.is_member());
-- The log is written by the scan; members read it, mark it seen and delete entries.
drop policy if exists "members read own alert log" on public.alert_log;
create policy "members read own alert log" on public.alert_log for select using (user_id = auth.uid() and public.is_member());
drop policy if exists "members mark own alert log" on public.alert_log;
create policy "members mark own alert log" on public.alert_log for update
  using (user_id = auth.uid() and public.is_member()) with check (user_id = auth.uid());
drop policy if exists "members delete own alert log" on public.alert_log;
create policy "members delete own alert log" on public.alert_log for delete using (user_id = auth.uid() and public.is_member());

revoke all on public.alerts, public.alert_log from anon, authenticated;
grant select, insert, update, delete on public.alerts to authenticated;
grant select, delete on public.alert_log to authenticated;
grant update (seen) on public.alert_log to authenticated;
grant all on public.alerts, public.alert_log to service_role;

-- Log entries older than 90 days are deleted (Sundays 03:07 IST).
select cron.unschedule(jobid) from cron.job where jobname = 'luxboom-alert-log-retention';
select cron.schedule(
  'luxboom-alert-log-retention',
  '37 21 * * 0',
  $$delete from public.alert_log where fired_at < now() - interval '90 days'$$
);
