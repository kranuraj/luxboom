-- Security hardening. Run once in Supabase → SQL Editor; safe to run again.

-- Helper functions are only for signed-in users' security rules, not for anonymous callers.
revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_member() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_member() to authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- Anonymous visitors get nothing from any table.
revoke all on public.profiles, public.settings, public.signals, public.feed_meta from anon;

-- Members may only change their name and TradingView username, through complete_profile().
revoke update on public.profiles from authenticated;
grant update (status) on public.profiles to authenticated;  -- used by admins only (see policy)

-- Row security stays on for every table (FORCE is deliberately not used: the helper
-- functions read profiles as the table owner, and forcing it would make them loop).
alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.signals enable row level security;
alter table public.feed_meta enable row level security;

-- Settings: only the history window is allowed, and only sensible values.
alter table public.settings drop constraint if exists settings_known_keys;
alter table public.settings add constraint settings_known_keys check (key in ('lookback_days', 'exchanges'));
alter table public.settings drop constraint if exists settings_lookback_range;
alter table public.settings add constraint settings_lookback_range
  check (key <> 'lookback_days' or (jsonb_typeof(value) = 'number' and (value)::int between 7 and 365));

-- Profile text length limits.
alter table public.profiles drop constraint if exists profiles_name_length;
alter table public.profiles add constraint profiles_name_length check (full_name is null or char_length(full_name) <= 80);
alter table public.profiles drop constraint if exists profiles_tv_length;
alter table public.profiles add constraint profiles_tv_length check (tradingview_username is null or char_length(tradingview_username) <= 40);

-- Exchanges shown to members (admin switch). Value is a JSON list: ["NSE","BSE"], ["NSE"] or ["BSE"].
alter table public.settings drop constraint if exists settings_exchanges_valid;
alter table public.settings add constraint settings_exchanges_valid
  check (key <> 'exchanges' or (jsonb_typeof(value) = 'array' and jsonb_array_length(value) between 1 and 2
                                and value <@ '["NSE","BSE"]'::jsonb));
insert into public.settings (key, value) values ('exchanges', '["NSE","BSE"]') on conflict (key) do nothing;
