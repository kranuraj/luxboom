-- Personal watch lists: each member's own (one list, up to 50 stocks); admins can have any number of
-- lists and stocks. Members read and change only their own rows. Safe to run again.
create table if not exists public.watchlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default 'Watchlist' check (char_length(name) between 1 and 40),
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists watchlists_user_idx on public.watchlists (user_id, position);

create table if not exists public.watchlist_items (
  list_id uuid not null references public.watchlists (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exchange text not null check (exchange ~ '^[A-Z]{2,6}$'),
  symbol text not null check (char_length(symbol) between 1 and 40),
  position int not null default 0,
  added_at timestamptz not null default now(),
  primary key (list_id, exchange, symbol)
);
create index if not exists watchlist_items_user_idx on public.watchlist_items (user_id);

-- Limits, checked in the database (not just the page): members get 1 list and 50 stocks in total.
create or replace function public.watchlist_limits() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_admin() then
    return new;
  end if;
  if tg_table_name = 'watchlists' then
    if (select count(*) from public.watchlists w where w.user_id = new.user_id) >= 1 then
      raise exception 'Members have one watch list';
    end if;
  else
    -- Reordering re-saves existing rows: not a new stock.
    if exists (select 1 from public.watchlist_items i where i.list_id = new.list_id and i.exchange = new.exchange and i.symbol = new.symbol) then
      return new;
    end if;
    if (select count(*) from public.watchlist_items i where i.user_id = new.user_id) >= 50 then
      raise exception 'Watch list full (50 stocks)';
    end if;
    -- An item belongs to a list of the same member.
    if not exists (select 1 from public.watchlists w where w.id = new.list_id and w.user_id = new.user_id) then
      raise exception 'Not your watch list';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.watchlist_limits() from public, anon, authenticated;

drop trigger if exists watchlists_limit on public.watchlists;
create trigger watchlists_limit before insert on public.watchlists for each row execute function public.watchlist_limits();
drop trigger if exists watchlist_items_limit on public.watchlist_items;
create trigger watchlist_items_limit before insert on public.watchlist_items for each row execute function public.watchlist_limits();

alter table public.watchlists enable row level security;
alter table public.watchlist_items enable row level security;

drop policy if exists "members own watchlists" on public.watchlists;
create policy "members own watchlists" on public.watchlists for all
  using (user_id = auth.uid() and public.is_member())
  with check (user_id = auth.uid() and public.is_member());
drop policy if exists "members own watchlist items" on public.watchlist_items;
create policy "members own watchlist items" on public.watchlist_items for all
  using (user_id = auth.uid() and public.is_member())
  with check (user_id = auth.uid() and public.is_member()
    and exists (select 1 from public.watchlists w where w.id = list_id and w.user_id = auth.uid()));

revoke all on public.watchlists, public.watchlist_items from anon, authenticated;
grant select, insert, update, delete on public.watchlists, public.watchlist_items to authenticated;
grant all on public.watchlists, public.watchlist_items to service_role;
