-- RS Ratings over 1, 3, 6, 9 and 12 months (each 1-99, against every scanned stock), for the small
-- ratings box on the DVRS panel. One column holding the five numbers in that order.
-- Safe to run again; nothing existing changes.
alter table public.rs_daily add column if not exists rs_ratings smallint[];

-- Should show one row: rs_ratings | ARRAY
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'rs_daily' and column_name = 'rs_ratings';
