-- Model Book: charts a member saved to study, each with its date, a folder and a note. Private to the
-- member; an admin can share an example with every member. Safe to run again.
create table if not exists public.model_book (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  folder text not null check (char_length(btrim(folder)) between 1 and 40),
  exchange text not null check (exchange in ('NSE', 'BSE')),
  symbol text not null check (char_length(symbol) between 1 and 40),
  tf text not null default 'D' check (tf in ('D', 'W', 'M')),
  day date not null,
  note text not null default '' check (char_length(note) <= 2000),
  shared boolean not null default false,
  -- How it went after that day, in %: best rise and worst fall from its close, over this many candles.
  best numeric,
  worst numeric,
  seen int not null default 0 check (seen between 0 and 60),
  -- The small picture: about 90 candles around the day, scaled to whole numbers.
  pic jsonb check (pic is null or pg_column_size(pic) < 8000),
  created_at timestamptz not null default now()
);
create index if not exists model_book_user_idx on public.model_book (user_id, created_at desc);
create index if not exists model_book_shared_idx on public.model_book (created_at desc) where shared;

-- Members keep up to 100 charts (admins: no limit), checked here and not just on the page.
create or replace function public.model_book_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() and (select count(*) from public.model_book b where b.user_id = new.user_id) >= 100 then
    raise exception 'Model Book full (100 charts)';
  end if;
  return new;
end;
$$;
revoke all on function public.model_book_limit() from public, anon, authenticated;
drop trigger if exists model_book_limit on public.model_book;
create trigger model_book_limit before insert on public.model_book for each row execute function public.model_book_limit();

alter table public.model_book enable row level security;

-- Read: your own, and the shared examples. Nobody, admins included, reads another member's private ones.
drop policy if exists "read own and shared model book" on public.model_book;
create policy "read own and shared model book" on public.model_book for select
  using (public.is_member() and (user_id = auth.uid() or shared));
drop policy if exists "add to own model book" on public.model_book;
create policy "add to own model book" on public.model_book for insert
  with check (public.is_member() and user_id = auth.uid() and (not shared or public.is_admin()));
-- Shared examples are looked after by any admin.
drop policy if exists "change own model book" on public.model_book;
create policy "change own model book" on public.model_book for update
  using (public.is_member() and (user_id = auth.uid() or (shared and public.is_admin())))
  with check ((user_id = auth.uid() and not shared) or public.is_admin());
drop policy if exists "delete own model book" on public.model_book;
create policy "delete own model book" on public.model_book for delete
  using (public.is_member() and (user_id = auth.uid() or (shared and public.is_admin())));

-- Everything but the account ids: a shared example doesn't say whose it is, and nobody can move a chart to
-- another account, stock or day.
revoke all on public.model_book from anon, authenticated;
grant select (id, folder, exchange, symbol, tf, day, note, shared, best, worst, seen, pic, created_at) on public.model_book to authenticated;
grant insert (folder, exchange, symbol, tf, day, note, shared, best, worst, seen, pic) on public.model_book to authenticated;
grant update (folder, note, shared, best, worst, seen, pic) on public.model_book to authenticated;
grant delete on public.model_book to authenticated;
grant all on public.model_book to service_role;

-- Check: 4 policies.
select count(*) as policies from pg_policies where schemaname = 'public' and tablename = 'model_book';
