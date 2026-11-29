-- Admin → Settings → Charts couldn't be saved ("Run supabase/chart-links.sql first"): the database's list
-- of allowed settings never included the chart settings. This adds them, and checks their values.
-- Safe to run again.
alter table public.settings drop constraint if exists settings_known_keys;
alter table public.settings add constraint settings_known_keys
  check (key in ('lookback_days', 'exchanges', 'themes_visible', 'rs_benchmark', 'rs_visible', 'chart_links', 'chart_style_defaults'));

-- Which chart a stock name opens: a list of "lux" and / or "tv", at least one.
alter table public.settings drop constraint if exists settings_chart_links_valid;
alter table public.settings add constraint settings_chart_links_valid
  check (key <> 'chart_links' or (jsonb_typeof(value) = 'array' and jsonb_array_length(value) between 1 and 2
    and value <@ '["lux", "tv"]'::jsonb));
