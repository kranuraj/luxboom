-- Security check: read-only, changes nothing, shows no names or emails.
-- Run in Supabase → SQL Editor and paste the one result cell to Claude.
select jsonb_build_object(
  'tables_without_rls', (select coalesce(jsonb_agg(c.relname order by 1), '[]') from pg_class c join pg_namespace n on n.oid = c.relnamespace
                          where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  'open_to_anyone_policies', (select coalesce(jsonb_agg(jsonb_build_array(schemaname, tablename, policyname, cmd) order by tablename), '[]') from pg_policies
                          where schemaname in ('public', 'storage') and (btrim(coalesce(qual, '')) = 'true' or btrim(coalesce(with_check, '')) = 'true')),
  'anon_table_rights', (select coalesce(jsonb_agg(distinct jsonb_build_array(table_name, privilege_type)), '[]') from information_schema.role_table_grants
                          where table_schema = 'public' and grantee in ('anon', 'PUBLIC')),
  'anon_can_run', (select coalesce(jsonb_agg(p.proname order by 1), '[]') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                          where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')),
  'public_buckets', (select coalesce(jsonb_agg(id), '[]') from storage.buckets where public),
  'is_member', (select pg_get_functiondef('public.is_member()'::regprocedure)),
  'admins', (select count(*) from public.profiles where is_admin),
  'members_without_end_date', (select count(*) from public.profiles where not is_admin and status = 'approved' and expires_at is null),
  'members_with_end_date', (select count(*) from public.profiles where not is_admin and status = 'approved' and expires_at >= current_date)
)::text as security_check;
