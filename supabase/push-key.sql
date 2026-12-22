-- Alert notifications couldn't be turned on ("Notifications aren't ready yet"): the scan saves a public key
-- as the setting 'push_key', but the database's list of allowed settings didn't include it, so it was refused.
-- This adds it, and checks its value (87 letters and digits; it is public, not a secret). The next scan then
-- saves the key by itself. One step: if it fails, nothing changes. Safe to run again.
alter table public.settings
  drop constraint if exists settings_known_keys,
  add constraint settings_known_keys
    check (key in ('lookback_days', 'exchanges', 'themes_visible', 'rs_benchmark', 'rs_visible', 'chart_links', 'chart_style_defaults', 'mini_luxsuper', 'push_key')),
  drop constraint if exists settings_push_key_valid,
  add constraint settings_push_key_valid
    check (key <> 'push_key' or (jsonb_typeof(value) = 'string' and value #>> '{}' ~ '^[A-Za-z0-9_-]{87}$'));

-- Check: this should show one row that includes push_key.
select conname, pg_get_constraintdef(oid) as allowed from pg_constraint
where conrelid = 'public.settings'::regclass and conname = 'settings_known_keys';
