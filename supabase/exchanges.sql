-- Exchanges shown to members (admin switch). Value is a JSON list: ["NSE","BSE"], ["NSE"] or ["BSE"].
alter table public.settings drop constraint if exists settings_known_keys;
alter table public.settings add constraint settings_known_keys check (key in ('lookback_days', 'exchanges'));
alter table public.settings drop constraint if exists settings_exchanges_valid;
alter table public.settings add constraint settings_exchanges_valid
  check (key <> 'exchanges' or (jsonb_typeof(value) = 'array' and jsonb_array_length(value) between 1 and 2
                                and value <@ '["NSE","BSE"]'::jsonb));
insert into public.settings (key, value) values ('exchanges', '["NSE","BSE"]') on conflict (key) do nothing;
