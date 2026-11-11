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
