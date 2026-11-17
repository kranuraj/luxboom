-- LuxBoom schema. Run once in Supabase → SQL Editor.

-- Members ---------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'removed')),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- Every new sign-in gets a pending profile.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select status = 'approved' or is_admin from public.profiles where id = auth.uid()), false);
$$;

-- Settings (admin-editable) ----------------------------------------------
create table if not exists public.settings (
  key text primary key,
  value jsonb not null
);
insert into public.settings (key, value) values ('lookback_days', '90') on conflict (key) do nothing;

-- Signals (written by the scheduled job with the service key) --------------
create table if not exists public.signals (
  exchange text not null check (exchange in ('NSE', 'BSE')),
  symbol text not null,
  name text,
  signal_type text not null check (signal_type in ('green_dot', 'breakout')),
  signal_date date not null,
  green_dot_date date,
  dot_shade text check (dot_shade in ('dark', 'light')),
  ema_order text,          -- e.g. '10,20,50,200', highest EMA first
  close numeric,
  rvol numeric,            -- volume ÷ average volume
  listed_on date,          -- listing date for stocks listed in the last two years (IPO filter)
  scanned_at timestamptz,  -- which scan wrote the row; older rows are cleared after each scan
  primary key (exchange, symbol, signal_type, signal_date)
);
create index if not exists signals_recent on public.signals (exchange, signal_date desc);

create table if not exists public.feed_meta (
  exchange text primary key check (exchange in ('NSE', 'BSE')),
  updated_at timestamptz not null default now(),
  status text not null default 'provisional' check (status in ('provisional', 'confirmed'))
);

-- Row Level Security --------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.signals enable row level security;
alter table public.feed_meta enable row level security;

drop policy if exists "read own profile or admin" on public.profiles;
create policy "read own profile or admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists "admin updates profiles" on public.profiles;
create policy "admin updates profiles" on public.profiles
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "members read settings" on public.settings;
create policy "members read settings" on public.settings
  for select using (public.is_member());

drop policy if exists "admin writes settings" on public.settings;
create policy "admin writes settings" on public.settings
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "members read signals" on public.signals;
create policy "members read signals" on public.signals
  for select using (public.is_member());

drop policy if exists "members read feed" on public.feed_meta;
create policy "members read feed" on public.feed_meta
  for select using (public.is_member());

-- After your first sign-in, make yourself admin (replace the email):
-- update public.profiles set is_admin = true, status = 'approved' where email = 'you@example.com';

-- Table access for signed-in users. The policies above still decide which rows each person can see or change.
-- (Newer Supabase projects don't grant this automatically.) Signed-out visitors get nothing.
grant usage on schema public to authenticated;
grant select on public.profiles, public.settings, public.signals, public.feed_meta to authenticated;
grant update (status) on public.profiles to authenticated;
grant insert, update on public.settings to authenticated;

-- The scanner writes with the secret (service_role) key.
grant usage on schema public to service_role;
grant all on public.profiles, public.settings, public.signals, public.feed_meta to service_role;

-- Added later; safe to run again on an existing database.
alter table public.signals add column if not exists listed_on date;
alter table public.signals add column if not exists scanned_at timestamptz;

-- Member details collected after first sign-in.
alter table public.profiles add column if not exists full_name text;
alter table public.profiles add column if not exists tradingview_username text;

-- Members fill in only their own name and TradingView username; nothing else on their profile.
create or replace function public.complete_profile(p_name text, p_tradingview text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(trim(p_name), '') = '' or coalesce(trim(p_tradingview), '') = '' then
    raise exception 'Name and TradingView username are required';
  end if;
  update public.profiles
     set full_name = left(trim(p_name), 80),
         tradingview_username = left(trim(p_tradingview), 40)
   where id = auth.uid();
end;
$$;
revoke all on function public.complete_profile(text, text) from public, anon;
grant execute on function public.complete_profile(text, text) to authenticated;
-- Username + password logins created by the admin, with an optional expiry date. Safe to run again.
-- The username is also the member's TradingView username.
alter table public.profiles add column if not exists username text;
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles add constraint profiles_username_format
  check (username is null or username ~ '^[a-z0-9._-]{2,40}$');
create unique index if not exists profiles_username_key on public.profiles (username);

-- Last day of access (India time). Empty means no expiry.
alter table public.profiles add column if not exists expires_at date;

-- Members past their expiry date can't read anything.
create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select is_admin
        or (status = 'approved' and (expires_at is null or expires_at >= (now() at time zone 'Asia/Kolkata')::date))
      from public.profiles where id = auth.uid()
  ), false);
$$;

-- Name is optional. Members with a username keep it as their TradingView username.
create or replace function public.complete_profile(p_name text, p_tradingview text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_username text;
begin
  select username into v_username from public.profiles where id = auth.uid();
  if v_username is null and coalesce(trim(p_tradingview), '') = '' then
    raise exception 'TradingView username is required';
  end if;
  update public.profiles
     set full_name = nullif(left(trim(coalesce(p_name, '')), 80), ''),
         tradingview_username = coalesce(v_username, left(trim(p_tradingview), 40))
   where id = auth.uid();
end;
$$;
revoke all on function public.complete_profile(text, text) from public, anon;
grant execute on function public.complete_profile(text, text) to authenticated;
-- Extra numbers for the Purple Diamond table. Safe to run again.
alter table public.signals add column if not exists dot_close numeric;  -- close on the green dot day (for Δ)
alter table public.signals add column if not exists adr_pct numeric;    -- ADR %, as in the indicator's table
alter table public.signals add column if not exists rsi numeric;        -- RSI 14 on the latest day
alter table public.signals add column if not exists channel_dev numeric; -- signal close in the deviation channel, in deviations from the middle line
alter table public.signals add column if not exists from_high52 numeric; -- % from the 52-week high (latest close), as in the indicator's table

-- Security round 2 (also in supabase/security-2.sql).

-- 1. Sign a person out everywhere (or everywhere but one session). Only the server key may call it.
create or replace function public.end_sessions(p_user uuid, p_keep uuid default null)
returns void language sql security definer set search_path = '' as $$
  delete from auth.sessions where user_id = p_user and (p_keep is null or id <> p_keep);
$$;
revoke all on function public.end_sessions(uuid, uuid) from public, anon, authenticated;
grant execute on function public.end_sessions(uuid, uuid) to service_role;

-- 2. Only logins made by the admin are approved. Anyone who signs themselves up through the
--    public API lands in Removed, so they can't be approved by mistake from the Waiting list.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, status)
  values (
    new.id,
    new.email,
    case when coalesce(new.raw_app_meta_data ->> 'created_by_admin', '') = 'true' then 'approved' else 'removed' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- 3. TradingView usernames: letters, numbers, dots, dashes, underscores (new and changed rows).
alter table public.profiles drop constraint if exists profiles_tv_format;
alter table public.profiles add constraint profiles_tv_format
  check (tradingview_username is null or tradingview_username ~ '^[A-Za-z0-9_.-]{2,40}$') not valid;

-- 4. Signed-in users get exactly the table rights the app needs; the row rules still decide which rows.
revoke all on public.profiles, public.settings, public.signals, public.feed_meta from authenticated;
grant select on public.profiles, public.settings, public.signals, public.feed_meta to authenticated;
grant update (status) on public.profiles to authenticated;
grant insert, update on public.settings to authenticated;

-- 5. Helper functions resolve nothing through the search path.
alter function public.is_admin() set search_path = '';
alter function public.is_member() set search_path = '';
alter function public.complete_profile(text, text) set search_path = '';

-- Terms of use acceptance. Safe to run again.
alter table public.profiles add column if not exists terms_version int;
alter table public.profiles add column if not exists terms_accepted_at timestamptz;


-- Terms of use: published versions and the agreement log. Safe to run again.

-- Every published version of the terms. Anyone may read them; only the server key writes.
create table if not exists public.terms_documents (
  version int primary key,
  body text not null,
  created_at timestamptz not null default now(),
  created_by uuid
);
alter table public.terms_documents enable row level security;
drop policy if exists "anyone reads terms" on public.terms_documents;
create policy "anyone reads terms" on public.terms_documents for select using (true);
grant select on public.terms_documents to anon, authenticated;
grant all on public.terms_documents to service_role;

-- Evidence of every answer to the terms. Only admins can read it; only the server key adds to it;
-- nobody can change or remove an entry.
create table if not exists public.terms_acceptances (
  id bigint generated always as identity primary key,
  user_id uuid,
  action text not null check (action in ('accepted', 'declined')),
  version int not null,
  terms_sha256 text not null,
  accepted_at timestamptz not null default now(),
  client_time timestamptz,
  client_timezone text,
  read_to_end boolean,
  ip text,
  user_agent text,
  session_id text,
  username text,
  full_name text,
  email text
);
create index if not exists terms_acceptances_recent on public.terms_acceptances (accepted_at desc);
alter table public.terms_acceptances enable row level security;
drop policy if exists "admins read the terms log" on public.terms_acceptances;
create policy "admins read the terms log" on public.terms_acceptances for select using (public.is_admin());
grant select on public.terms_acceptances to authenticated;
grant select, insert on public.terms_acceptances to service_role;

create or replace function public.terms_log_is_permanent()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'The terms agreement log cannot be changed or deleted';
end;
$$;
drop trigger if exists terms_log_no_change on public.terms_acceptances;
create trigger terms_log_no_change before update or delete on public.terms_acceptances
  for each row execute function public.terms_log_is_permanent();
drop trigger if exists terms_log_no_truncate on public.terms_acceptances;
create trigger terms_log_no_truncate before truncate on public.terms_acceptances
  for each statement execute function public.terms_log_is_permanent();
-- Launch hardening. Run after terms-2.sql. Safe to run again.

-- 1. The old "I agreed" shortcut skipped the agreement log. Agreement is now recorded only by the server.
drop function if exists public.accept_terms(int);

-- 2. Members who haven't agreed to the current terms can't read signals, even straight from the API.
create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.is_admin
        or (p.status = 'approved'
            and (p.expires_at is null or p.expires_at >= (now() at time zone 'Asia/Kolkata')::date)
            and coalesce(p.terms_version, 0) >= coalesce((select max(d.version) from public.terms_documents d), 2))
      from public.profiles p where p.id = auth.uid()
  ), false);
$$;

-- 3. Only approved members and admins can edit their details.
create or replace function public.complete_profile(p_name text, p_tradingview text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_username text;
begin
  select username into v_username from public.profiles
   where id = auth.uid() and (is_admin or status = 'approved');
  if not found then
    raise exception 'Not allowed';
  end if;
  if v_username is null and coalesce(trim(p_tradingview), '') = '' then
    raise exception 'TradingView username is required';
  end if;
  update public.profiles
     set full_name = nullif(left(trim(coalesce(p_name, '')), 80), ''),
         tradingview_username = coalesce(v_username, left(trim(p_tradingview), 40))
   where id = auth.uid();
end;
$$;
revoke all on function public.complete_profile(text, text) from public, anon;
grant execute on function public.complete_profile(text, text) to authenticated;

-- 4. The terms tables: read-only for everyone but the server key.
revoke all on public.terms_documents, public.terms_acceptances from anon, authenticated;
grant select on public.terms_documents to anon, authenticated;
grant select on public.terms_acceptances to authenticated;

-- Published versions stay: the log's fingerprints point at them.
create or replace function public.terms_versions_are_permanent()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Published terms cannot be changed or deleted; publish a new version instead';
end;
$$;
drop trigger if exists terms_documents_no_change on public.terms_documents;
create trigger terms_documents_no_change before update or delete on public.terms_documents
  for each row execute function public.terms_versions_are_permanent();
drop trigger if exists terms_documents_no_truncate on public.terms_documents;
create trigger terms_documents_no_truncate before truncate on public.terms_documents
  for each statement execute function public.terms_versions_are_permanent();

-- 5. The temporary-password flag lives only where the server sets it (app_metadata).
--    Copies the old flag across for logins made before that move.
update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
       || jsonb_build_object('temp_password', coalesce(raw_user_meta_data ->> 'temp_password', 'false') = 'true')
 where not (coalesce(raw_app_meta_data, '{}'::jsonb) ? 'temp_password');

-- 6. The terms log also records the "I'm 18 or older and I've read the Privacy notice" tick.
alter table public.terms_acceptances add column if not exists confirmed_adult boolean;

-- Themes tab: theme baskets (edited in Admin → Themes), the latest theme readings written by the
-- scanner, and one reading per day for history. Safe to run again.

-- Theme baskets: a name and the NSE symbols in it.
create table if not exists public.themes (
  id bigint generated always as identity primary key,
  name text not null unique check (char_length(name) between 2 and 40),
  symbols text[] not null default '{}' check (cardinality(symbols) <= 60),
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.themes enable row level security;
drop policy if exists "members read themes" on public.themes;
create policy "members read themes" on public.themes for select using (public.is_member());
drop policy if exists "admins manage themes" on public.themes;
create policy "admins manage themes" on public.themes for all using (public.is_admin()) with check (public.is_admin());
revoke all on public.themes from anon;
grant select, insert, update, delete on public.themes to authenticated;
grant all on public.themes to service_role;

-- The latest readings per exchange, as one JSON document (see lib/themes.ts for its shape).
create table if not exists public.theme_feed (
  exchange text primary key check (exchange in ('NSE', 'BSE')),
  updated_at timestamptz not null default now(),
  data jsonb not null
);
alter table public.theme_feed enable row level security;
drop policy if exists "members read theme feed" on public.theme_feed;
create policy "members read theme feed" on public.theme_feed for select using (public.is_member());
revoke all on public.theme_feed from anon;
grant select on public.theme_feed to authenticated;
grant all on public.theme_feed to service_role;

-- One compact reading per trading day, for looking back at when a theme turned.
create table if not exists public.theme_history (
  day date not null,
  exchange text not null check (exchange in ('NSE', 'BSE')),
  data jsonb not null,
  primary key (day, exchange)
);
alter table public.theme_history enable row level security;
drop policy if exists "members read theme history" on public.theme_history;
create policy "members read theme history" on public.theme_history for select using (public.is_member());
revoke all on public.theme_history from anon;
grant select on public.theme_history to authenticated;
grant all on public.theme_history to service_role;

-- Whether members see the Themes tab (admins always do).
alter table public.settings drop constraint if exists settings_known_keys;
alter table public.settings add constraint settings_known_keys check (key in ('lookback_days', 'exchanges', 'themes_visible'));
alter table public.settings drop constraint if exists settings_themes_visible_valid;
alter table public.settings add constraint settings_themes_visible_valid
  check (key <> 'themes_visible' or jsonb_typeof(value) = 'boolean');
insert into public.settings (key, value) values ('themes_visible', 'false') on conflict (key) do nothing;

-- Starter themes (edit freely in Admin → Themes). Symbols NSE doesn't list are reported there.
insert into public.themes (name, symbols, position) values
  ('Defence', '{HAL,BEL,BDL,MAZDOCK,COCHINSHIP,GRSE,BEML,DATAPATTNS,ASTRAMICRO,PARAS,SOLARINDS,MTARTECH,ZENTEC}', 1),
  ('Railways', '{IRFC,RVNL,IRCON,RAILTEL,IRCTC,TITAGARH,JWL,TEXRAIL,RITES,HBLENGINE}', 2),
  ('PSU Banks', '{SBIN,BANKBARODA,PNB,CANBK,UNIONBANK,INDIANB,BANKINDIA,MAHABANK,CENTRALBK,IOB,UCOBANK,PSB}', 3),
  ('Private Banks', '{HDFCBANK,ICICIBANK,KOTAKBANK,AXISBANK,INDUSINDBK,FEDERALBNK,IDFCFIRSTB,BANDHANBNK,RBLBANK,AUBANK,YESBANK}', 4),
  ('NBFC & Lenders', '{BAJFINANCE,BAJAJFINSV,CHOLAFIN,SHRIRAMFIN,MUTHOOTFIN,MANAPPURAM,M&MFIN,LICHSGFIN,PFC,RECLTD,SBICARD,POONAWALLA}', 5),
  ('Capital Markets', '{BSE,MCX,CDSL,ANGELONE,CAMS,KFINTECH,MOTILALOFS,NUVAMA,IIFL,360ONE,HDFCAMC,NAM-INDIA}', 6),
  ('IT Services', '{TCS,INFY,HCLTECH,WIPRO,TECHM,PERSISTENT,COFORGE,MPHASIS,LTTS,KPITTECH,TATAELXSI,CYIENT,SONATSOFTW}', 7),
  ('Pharma', '{SUNPHARMA,DRREDDY,CIPLA,DIVISLAB,LUPIN,AUROPHARMA,ZYDUSLIFE,TORNTPHARM,ALKEM,GLENMARK,BIOCON,IPCALAB,LAURUSLABS,MANKIND}', 8),
  ('Hospitals & Diagnostics', '{APOLLOHOSP,MAXHEALTH,FORTIS,NH,MEDANTA,RAINBOW,KIMS,ASTERDM,METROPOLIS,LALPATHLAB}', 9),
  ('Auto', '{MARUTI,M&M,TMPV,BAJAJ-AUTO,EICHERMOT,HEROMOTOCO,TVSMOTOR,ASHOKLEY,ESCORTS}', 10),
  ('Auto Components', '{BOSCHLTD,MOTHERSON,SONACOMS,UNOMINDA,BHARATFORG,EXIDEIND,ARE&M,ENDURANCE,SCHAEFFLER,TIINDIA,BALKRISIND,MRF,APOLLOTYRE}', 11),
  ('EV & Batteries', '{OLAELEC,EXIDEIND,ARE&M,SONACOMS,UNOMINDA,OLECTRA,JBMA,GREAVESCOT,HBLENGINE,TATAPOWER}', 12),
  ('Power & Utilities', '{NTPC,POWERGRID,TATAPOWER,ADANIPOWER,JSWENERGY,NHPC,SJVN,TORNTPOWER,CESC,NLCINDIA,IEX}', 13),
  ('Renewable Energy', '{ADANIGREEN,WAAREEENER,PREMIERENE,SUZLON,INOXWIND,KPIGREEN,BORORENEW,NTPCGREEN,ACMESOLAR,SWSOLAR}', 14),
  ('Capital Goods', '{LT,SIEMENS,ABB,CGPOWER,BHEL,THERMAX,CUMMINSIND,KEC,KPIL,TRITURBINE,HONAUT,POWERINDIA}', 15),
  ('Cables & Electricals', '{POLYCAB,KEI,HAVELLS,FINCABLES,RRKABEL,CROMPTON,VGUARD}', 16),
  ('Electronics (EMS)', '{DIXON,KAYNES,SYRMA,AMBER,AVALON,PGEL,CYIENTDLM}', 17),
  ('Metals & Mining', '{TATASTEEL,JSWSTEEL,HINDALCO,VEDL,SAIL,JINDALSTEL,NMDC,NATIONALUM,HINDZINC,HINDCOPPER,APLAPOLLO,JSL}', 18),
  ('Oil & Gas', '{RELIANCE,ONGC,OIL,BPCL,IOC,HINDPETRO,GAIL,PETRONET,IGL,MGL,ATGL}', 19),
  ('Chemicals', '{PIDILITIND,SRF,DEEPAKNTR,AARTIIND,NAVINFLUOR,ATUL,PIIND,TATACHEM,FLUOROCHEM,CLEAN,VINATIORGA,UPL}', 20),
  ('FMCG', '{HINDUNILVR,ITC,NESTLEIND,BRITANNIA,DABUR,MARICO,GODREJCP,COLPAL,TATACONSUM,EMAMILTD,VBL,UBL,RADICO}', 21),
  ('Consumer & Retail', '{TITAN,TRENT,DMART,VOLTAS,BLUESTARCO,KALYANKJIL,PAGEIND,METROBRAND,NYKAA,ETERNAL,SWIGGY}', 22),
  ('Realty', '{DLF,GODREJPROP,OBEROIRLTY,PRESTIGE,LODHA,PHOENIXLTD,BRIGADE,SOBHA,SUNTECK,MAHLIFE}', 23),
  ('Cement & Building', '{ULTRACEMCO,SHREECEM,AMBUJACEM,ACC,DALBHARAT,JKCEMENT,RAMCOCEM,ASTRAL,SUPREMEIND,KAJARIACER,CERA}', 24),
  ('Telecom & Networking', '{BHARTIARTL,IDEA,INDUSTOWER,TATACOMM,HFCL,STLTECH,TEJASNET,ROUTE}', 25),
  ('Shipping & Logistics', '{ADANIPORTS,JSWINFRA,SCI,GESHIP,CONCOR,DREDGECORP,DELHIVERY,BLUEDART}', 26),
  ('Sugar & Ethanol', '{BALRAMCHIN,EIDPARRY,TRIVENI,DHAMPURSUG,RENUKA,BAJAJHIND,PRAJIND}', 27)
on conflict (name) do nothing;

-- RS tab (LuxRS): relative strength readings for every stock, one row per stock per session for the
-- last 10 sessions, written by the scanner. Safe to run again.

create table if not exists public.rs_daily (
  exchange text not null check (exchange in ('NSE', 'BSE')),
  symbol text not null,
  day date not null,
  name text,
  -- LuxRS readings on that day.
  ts numeric,               -- Trend Score (smoothed), −100 to +100
  ms numeric,               -- Momentum Score, (RSI 14 − 50) × 2
  rs_nh boolean not null default false,       -- RS line at a new 52-week high
  rs_before boolean not null default false,   -- ... while price is not at a new 52-week high
  bg boolean not null default false,          -- bullish background (Trend Score above 20)
  bg_started boolean not null default false,  -- bullish background started that day
  trend_up boolean not null default false,    -- Trend Score crossed above 0
  strong_bull boolean not null default false, -- Trend Score crossed above 60
  -- Context on that day.
  close numeric,
  day_change numeric,       -- stock % change that day
  market_change numeric,    -- benchmark % change that day
  from_high52 numeric,      -- % from the 52-week high close
  rvol numeric,             -- volume ÷ the previous 21 sessions' average
  rsi numeric,
  ema_order text,           -- EMAs by value, highest first, e.g. '10,20,50,200'
  ltp numeric,              -- latest close (same on every row of a stock)
  scanned_at timestamptz not null default now(),
  primary key (exchange, symbol, day)
);
create index if not exists rs_daily_day on public.rs_daily (exchange, day desc);
create index if not exists rs_daily_nh on public.rs_daily (exchange, day desc) where rs_nh;
alter table public.rs_daily enable row level security;
drop policy if exists "members read rs" on public.rs_daily;
create policy "members read rs" on public.rs_daily for select using (public.is_member());
revoke all on public.rs_daily from anon, authenticated;
grant select on public.rs_daily to authenticated;
grant all on public.rs_daily to service_role;

-- When each exchange's RS readings were last written, and against which benchmark.
create table if not exists public.rs_meta (
  exchange text primary key check (exchange in ('NSE', 'BSE')),
  updated_at timestamptz not null default now(),
  status text not null default 'provisional' check (status in ('provisional', 'confirmed')),
  benchmark text,
  benchmark_name text,
  as_of date
);
alter table public.rs_meta enable row level security;
drop policy if exists "members read rs meta" on public.rs_meta;
create policy "members read rs meta" on public.rs_meta for select using (public.is_member());
revoke all on public.rs_meta from anon, authenticated;
grant select on public.rs_meta to authenticated;
grant all on public.rs_meta to service_role;

-- Settings: the RS benchmark (a Yahoo Finance index symbol and its name) and whether members see the tab.
alter table public.settings drop constraint if exists settings_known_keys;
alter table public.settings add constraint settings_known_keys
  check (key in ('lookback_days', 'exchanges', 'themes_visible', 'rs_benchmark', 'rs_visible'));
alter table public.settings drop constraint if exists settings_rs_benchmark_valid;
alter table public.settings add constraint settings_rs_benchmark_valid
  check (key <> 'rs_benchmark' or (jsonb_typeof(value) = 'object'
         and coalesce(value ->> 'symbol', '') ~ '^\^?[A-Za-z0-9._&-]{1,30}$'
         and char_length(coalesce(value ->> 'name', '')) between 1 and 40));
alter table public.settings drop constraint if exists settings_rs_visible_valid;
alter table public.settings add constraint settings_rs_visible_valid
  check (key <> 'rs_visible' or jsonb_typeof(value) = 'boolean');
insert into public.settings (key, value) values ('rs_benchmark', '{"symbol":"^CRSLDX","name":"Nifty 500"}') on conflict (key) do nothing;
insert into public.settings (key, value) values ('rs_visible', 'false') on conflict (key) do nothing;

-- The Themes and RS "show to members" switches, enforced by the database: while a switch is off,
-- only admins can read that tab's data, even straight from the API. Safe to run again.

-- True when a boolean setting is on (false if missing). Read with the owner's rights so RLS on
-- settings doesn't matter.
create or replace function public.setting_on(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select value = 'true'::jsonb from public.settings where key = p_key), false);
$$;
revoke all on function public.setting_on(text) from public, anon;
grant execute on function public.setting_on(text) to authenticated;

-- Themes tab data.
drop policy if exists "members read themes" on public.themes;
create policy "members read themes" on public.themes for select
  using (public.is_admin() or (public.is_member() and public.setting_on('themes_visible')));
drop policy if exists "members read theme feed" on public.theme_feed;
create policy "members read theme feed" on public.theme_feed for select
  using (public.is_admin() or (public.is_member() and public.setting_on('themes_visible')));
drop policy if exists "members read theme history" on public.theme_history;
create policy "members read theme history" on public.theme_history for select
  using (public.is_admin() or (public.is_member() and public.setting_on('themes_visible')));

-- RS tab data.
drop policy if exists "members read rs" on public.rs_daily;
create policy "members read rs" on public.rs_daily for select
  using (public.is_admin() or (public.is_member() and public.setting_on('rs_visible')));
drop policy if exists "members read rs meta" on public.rs_meta;
create policy "members read rs meta" on public.rs_meta for select
  using (public.is_admin() or (public.is_member() and public.setting_on('rs_visible')));

-- FnO filter: NSE stocks with futures & options, refreshed from NSE's F&O list by every NSE scan.
-- Safe to run again.
create table if not exists public.fno_stocks (
  symbol text primary key,
  updated_at timestamptz not null default now()
);
alter table public.fno_stocks enable row level security;
drop policy if exists "members read fno" on public.fno_stocks;
create policy "members read fno" on public.fno_stocks for select using (public.is_member());
revoke all on public.fno_stocks from anon, authenticated;
grant select on public.fno_stocks to authenticated;
grant all on public.fno_stocks to service_role;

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

-- Weekly timeframe: Green Dots, GD Breakouts and RS readings on weekly candles, written by the scanner
-- next to the daily ones. Same columns and access rules as signals / rs_daily. Run once in the
-- Supabase SQL editor; safe to run again.

create table if not exists public.signals_weekly (like public.signals including all);
alter table public.signals_weekly enable row level security;
drop policy if exists "members read weekly signals" on public.signals_weekly;
create policy "members read weekly signals" on public.signals_weekly for select using (public.is_member());
revoke all on public.signals_weekly from anon, authenticated;
grant select on public.signals_weekly to authenticated;
grant all on public.signals_weekly to service_role;

create table if not exists public.rs_weekly (like public.rs_daily including all);
alter table public.rs_weekly enable row level security;
drop policy if exists "members read weekly rs" on public.rs_weekly;
create policy "members read weekly rs" on public.rs_weekly for select
  using (public.is_admin() or (public.is_member() and public.setting_on('rs_visible')));
revoke all on public.rs_weekly from anon, authenticated;
grant select on public.rs_weekly to authenticated;
grant all on public.rs_weekly to service_role;

-- Market holidays (NSE's trading-holiday list, also used for BSE), fetched once a year by
-- .github/workflows/holidays.yml. Scheduled scans skip these days and the site shows the latest data.
-- Run once in the Supabase SQL editor; safe to run again.

create table if not exists public.market_holidays (
  day date not null,
  exchange text not null check (exchange in ('NSE', 'BSE')),
  name text,
  updated_at timestamptz not null default now(),
  primary key (day, exchange)
);
alter table public.market_holidays enable row level security;
drop policy if exists "members read holidays" on public.market_holidays;
create policy "members read holidays" on public.market_holidays for select using (public.is_member());
revoke all on public.market_holidays from anon, authenticated;
grant select on public.market_holidays to authenticated;
grant all on public.market_holidays to service_role;

-- RT (retest) tab: GD Breakouts whose price came back to the 10 / 20 EMA in the last 15 sessions (weeks
-- for retests_weekly), written by the scanner. Members read them, like signals. Run once in the Supabase
-- SQL editor; safe to run again.

create table if not exists public.retests (
  exchange text not null check (exchange in ('NSE', 'BSE')),
  symbol text not null,
  name text,
  breakout_date date not null,
  dot_date date,
  touch_date date,           -- the latest retest candle
  status text not null check (status in ('retesting', 'bounced')),
  bounce_date date,          -- first close above the retest candle's high
  ema int,                   -- 10 or 20: the EMA the retest reached (20 when both)
  trigger numeric,           -- the price to close above (retest high, or the breakout candle's high when inside)
  stop numeric,              -- the GD candle's low
  risk_pct numeric,          -- stop vs the latest close, %
  dist10 numeric,            -- latest close vs the 10 / 20 EMA, %
  dist20 numeric,
  inside_count int not null default 0,   -- candles since the breakout, all inside the breakout candle
  inside_bar boolean not null default false, -- the latest candle is inside the one before
  close numeric,
  rsi numeric,
  rvol numeric,
  ema_order text,
  scanned_at timestamptz,
  primary key (exchange, symbol, breakout_date)
);
alter table public.retests enable row level security;
drop policy if exists "members read retests" on public.retests;
create policy "members read retests" on public.retests for select using (public.is_member());
revoke all on public.retests from anon, authenticated;
grant select on public.retests to authenticated;
grant all on public.retests to service_role;

create table if not exists public.retests_weekly (like public.retests including all);
alter table public.retests_weekly enable row level security;
drop policy if exists "members read weekly retests" on public.retests_weekly;
create policy "members read weekly retests" on public.retests_weekly for select using (public.is_member());
revoke all on public.retests_weekly from anon, authenticated;
grant select on public.retests_weekly to authenticated;
grant all on public.retests_weekly to service_role;

-- RT tab: tightness and volume contraction on the latest candle (scanner/retest.py). Adds columns to the
-- retest tables. Run once in the Supabase SQL editor; safe to run again.
do $$
declare t text;
begin
  foreach t in array array['retests', 'retests_weekly'] loop
    execute format('alter table public.%I add column if not exists tight int', t);            -- 0–100, higher = tighter
    execute format('alter table public.%I add column if not exists nr7 boolean', t);           -- narrowest range of 7
    execute format('alter table public.%I add column if not exists squeeze boolean', t);       -- Bollinger inside Keltner
    execute format('alter table public.%I add column if not exists dry_up boolean', t);        -- volume under 70% of average, or lowest of 10
    execute format('alter table public.%I add column if not exists pocket_pivot boolean', t);  -- up day beating any down-day volume of 10
    execute format('alter table public.%I add column if not exists spread3 numeric', t);      -- last 3 closes, high to low, %
    execute format('alter table public.%I add column if not exists range_ratio numeric', t);  -- 5-day ÷ 20-day average range
    execute format('alter table public.%I add column if not exists vol_ratio numeric', t);    -- volume ÷ 20-day average
  end loop;
end $$;

-- Speed (supabase/speed.sql) ------------------------------------------------
-- Fixes "statement timeout" when the screener loads. Safe to run again.
-- 1. Row rules called is_member() / is_admin() once per row; wrapped in (select …) the database
--    checks once per request instead.
do $$
declare r record; q text; c text;
begin
  for r in select schemaname, tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' loop
    q := r.qual; c := r.with_check;
    if q is not null and q ~ '(public\.)?is_(member|admin)\(\)' and q !~ 'SELECT' then
      q := regexp_replace(q, '(public\.)?(is_member|is_admin)\(\)', '(select public.\2())', 'g');
      execute format('alter policy %I on %I.%I using (%s)', r.policyname, r.schemaname, r.tablename, q);
    end if;
    if c is not null and c ~ '(public\.)?is_(member|admin)\(\)' and c !~ 'SELECT' then
      c := regexp_replace(c, '(public\.)?(is_member|is_admin)\(\)', '(select public.\2())', 'g');
      execute format('alter policy %I on %I.%I with check (%s)', r.policyname, r.schemaname, r.tablename, c);
    end if;
  end loop;
end $$;

-- 2. Indexes in the order the screener reads the lists.
create index if not exists signals_feed on public.signals (exchange, signal_date desc, symbol, signal_type);
create index if not exists signals_weekly_feed on public.signals_weekly (exchange, signal_date desc, symbol, signal_type);
analyze public.signals;
analyze public.signals_weekly;
-- Devices and single session (supabase/devices.sql) -------------------------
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

-- Two sessions (supabase/two-sessions.sql) -----------------------------------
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

-- Sign-in fix (supabase/login-fix.sql) ---------------------------------------
-- Sign-in fix: a session is only treated as signed out when Supabase has actually ended it.
-- (Signing in on a third session deletes the oldest one in claim_session; that deletion is the signal.)
-- No list to fall out of step and no timing window, so a fresh sign-in can never be thrown out. Safe to run again.

-- Is the caller's own session still alive? Used by the site to send ended sessions to the login page.
create or replace function public.session_alive()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
     where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
       and s.user_id = auth.uid()
  );
$$;
revoke all on function public.session_alive() from public, anon;
grant execute on function public.session_alive() to authenticated;

-- Members read data from any session that's still alive (at most two, kept by claim_session). Admins always.
create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.is_admin
        or (p.status = 'approved'
            and (p.expires_at is null or p.expires_at >= (now() at time zone 'Asia/Kolkata')::date)
            and coalesce(p.terms_version, 0) >= coalesce((select max(d.version) from public.terms_documents d), 2)
            and exists (
              select 1 from auth.sessions s
               where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
                 and s.user_id = p.id
            ))
      from public.profiles p where p.id = auth.uid()
  ), false);
$$;

-- ADR % columns (supabase/adr-columns.sql) -----------------------------------
-- ADR % on the RS and RT tabs (daily and weekly). Safe to run again.
alter table public.rs_daily add column if not exists adr_pct numeric;
alter table public.rs_weekly add column if not exists adr_pct numeric;
alter table public.retests add column if not exists adr_pct numeric;
alter table public.retests_weekly add column if not exists adr_pct numeric;
