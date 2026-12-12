-- Scan tab for members: the admin chooses which scans members see (Admin → Screeners → "Members").
-- Members get only each shared scan's name and its stocks (finished results), never the rules.
-- Stage 2 is shared from the start. Safe to run again.
alter table public.screeners add column if not exists members boolean not null default false;
update public.screeners set members = true where builtin = 'stage2';

-- The shared scans' names, for members (the rules stay admin-only).
create or replace function public.member_scans()
returns table (id bigint, name text, builtin text, last_run timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.builtin, s.last_run from public.screeners s
  where s.members and s.enabled and public.is_member()
  order by s.position, s.id
$$;
revoke all on function public.member_scans() from public, anon;
grant execute on function public.member_scans() to authenticated;

create or replace function public.is_member_scan(scan bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.screeners s where s.id = scan and s.members and s.enabled)
$$;
revoke all on function public.is_member_scan(bigint) from public, anon;
grant execute on function public.is_member_scan(bigint) to authenticated;

drop policy if exists "members read shared scan hits" on public.screener_hits;
create policy "members read shared scan hits" on public.screener_hits for select
  using (public.is_member() and public.is_member_scan(screener_id));

-- 12 Dec (owner): every scan shared with members, and new ones shared by default.
update public.screeners set members = true;
alter table public.screeners alter column members set default true;
