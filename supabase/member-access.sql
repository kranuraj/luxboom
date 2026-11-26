-- One call instead of three for the page guard (lib/supabase/middleware.ts): the member's profile,
-- the latest Terms version and whether this session is still alive, together. Read with the member's
-- own session, so it only ever returns their own row. Safe to run again.
create or replace function public.member_access()
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(p)
    || jsonb_build_object(
         'latest_terms', (select max(d.version) from public.terms_documents d),
         'alive', exists (
           select 1 from auth.sessions s
            where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
              and s.user_id = auth.uid()
         )
       )
    from public.profiles p
   where p.id = auth.uid();
$$;
revoke all on function public.member_access() from public, anon;
grant execute on function public.member_access() to authenticated;
