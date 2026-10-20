-- Run once in Supabase → SQL Editor (after schema.sql).
-- Lets signed-in users reach the tables; the security rules still decide what each person can see or change.
grant usage on schema public to authenticated;
grant select on public.profiles, public.settings, public.signals, public.feed_meta to authenticated;
grant update (status) on public.profiles to authenticated;
grant insert, update on public.settings to authenticated;

-- The scanner writes with the secret (service_role) key.
grant usage on schema public to service_role;
grant all on public.profiles, public.settings, public.signals, public.feed_meta to service_role;
