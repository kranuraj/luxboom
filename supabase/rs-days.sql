-- RS days: the share of the last 21 sessions a stock did better than the index (0-100), for the RS tab.
-- Safe to run again; nothing existing changes.
alter table public.rs_daily add column if not exists rs_days smallint;

-- Should show one row: rs_days | smallint
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'rs_daily' and column_name = 'rs_days';
