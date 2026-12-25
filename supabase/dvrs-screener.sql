-- DVRS on the RS tab: the DVRS line's own readings next to the LuxRS ones (same members-only access).
-- Safe to run again; nothing existing changes. The numbers fill in with the next scan.
do $$
declare t text;
begin
  foreach t in array array['rs_daily', 'rs_weekly'] loop
    execute format('alter table public.%I
      add column if not exists dv_ts numeric,
      add column if not exists dv_ms numeric,
      add column if not exists dv_nh boolean,
      add column if not exists dv_before boolean,
      add column if not exists dv_green boolean,
      add column if not exists dv_started boolean,
      add column if not exists dv_line_up boolean,
      add column if not exists dv_trend_up boolean,
      add column if not exists dv_strong boolean', t);
  end loop;
end $$;

-- Should show 18
select count(*) as dvrs_columns
from information_schema.columns
where table_schema = 'public' and table_name in ('rs_daily', 'rs_weekly') and column_name like 'dv\_%';
