-- Model Book → Big movers: stocks that rose 40% or more, and ones that started the same way and didn't, as each
-- looked on the day. Written by the scanner; members only read them. Safe to run twice; it ends with 1.
create table if not exists public.big_movers (
  id uuid primary key default gen_random_uuid(),
  exchange text not null check (exchange in ('NSE', 'BSE')),
  symbol text not null check (char_length(symbol) between 1 and 40),
  day date not null,
  won boolean not null,
  note text not null default '',   -- how it looked that day
  after text not null default '',  -- how it behaved afterwards
  best numeric,
  worst numeric,
  seen int not null default 0,
  pic jsonb check (pic is null or pg_column_size(pic) < 8000),
  unique (exchange, symbol, day)
);
alter table public.big_movers enable row level security;
drop policy if exists "members read big movers" on public.big_movers;
create policy "members read big movers" on public.big_movers for select using (public.is_member());
revoke all on public.big_movers from anon, authenticated;
grant select on public.big_movers to authenticated;
grant all on public.big_movers to service_role;
select count(*) as policies from pg_policies where schemaname = 'public' and tablename = 'big_movers';
