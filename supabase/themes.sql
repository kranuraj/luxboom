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
-- Created only on a fresh database. Never replaced here, so re-running this file can't remove the
-- "show to members" switch that supabase/visibility.sql adds to this rule.
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'themes' and policyname = 'members read themes') then
    create policy "members read themes" on public.themes for select using (public.is_member());
  end if;
end $$;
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
-- Created only on a fresh database. Never replaced here, so re-running this file can't remove the
-- "show to members" switch that supabase/visibility.sql adds to this rule.
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'theme_feed' and policyname = 'members read theme feed') then
    create policy "members read theme feed" on public.theme_feed for select using (public.is_member());
  end if;
end $$;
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
-- Created only on a fresh database. Never replaced here, so re-running this file can't remove the
-- "show to members" switch that supabase/visibility.sql adds to this rule.
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'theme_history' and policyname = 'members read theme history') then
    create policy "members read theme history" on public.theme_history for select using (public.is_member());
  end if;
end $$;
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
