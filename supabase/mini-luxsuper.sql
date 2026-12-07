-- Admin → Settings → Charts: "LuxSuper channel in the small charts" switch (on or off for everyone).
-- Adds the setting to the allowed list. Safe to run again.
alter table public.settings drop constraint if exists settings_known_keys;
alter table public.settings add constraint settings_known_keys
  check (key in ('lookback_days', 'exchanges', 'themes_visible', 'rs_benchmark', 'rs_visible', 'chart_links', 'chart_style_defaults', 'mini_luxsuper'));
alter table public.settings drop constraint if exists settings_mini_luxsuper_valid;
alter table public.settings add constraint settings_mini_luxsuper_valid
  check (key <> 'mini_luxsuper' or jsonb_typeof(value) = 'boolean');
insert into public.settings (key, value) values ('mini_luxsuper', 'true'::jsonb) on conflict (key) do nothing;
