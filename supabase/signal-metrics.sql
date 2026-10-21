-- Extra numbers for the Purple Diamond table. Safe to run again.
alter table public.signals add column if not exists dot_close numeric;  -- close on the green dot day (for Δ)
alter table public.signals add column if not exists adr_pct numeric;    -- ADR %, as in the indicator's table
alter table public.signals add column if not exists rsi numeric;        -- RSI 14 on the latest day
alter table public.signals add column if not exists channel_dev numeric; -- signal close in the deviation channel, in deviations from the middle line
