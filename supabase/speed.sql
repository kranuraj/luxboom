-- Fixes "statement timeout" when the screener loads. Safe to run again.
-- 1. Row rules called is_member() / is_admin() once per row; wrapped in (select …) the database
--    checks once per request instead.
do $$
declare r record; q text; c text;
begin
  for r in select schemaname, tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' loop
    q := r.qual; c := r.with_check;
    if q is not null and q ~ '(public\.)?is_(member|admin)\(\)' and q !~ 'SELECT' then
      q := regexp_replace(q, '(public\.)?(is_member|is_admin)\(\)', '(select public.\2())', 'g');
      execute format('alter policy %I on %I.%I using (%s)', r.policyname, r.schemaname, r.tablename, q);
    end if;
    if c is not null and c ~ '(public\.)?is_(member|admin)\(\)' and c !~ 'SELECT' then
      c := regexp_replace(c, '(public\.)?(is_member|is_admin)\(\)', '(select public.\2())', 'g');
      execute format('alter policy %I on %I.%I with check (%s)', r.policyname, r.schemaname, r.tablename, c);
    end if;
  end loop;
end $$;

-- 2. Indexes in the order the screener reads the lists.
create index if not exists signals_feed on public.signals (exchange, signal_date desc, symbol, signal_type);
create index if not exists signals_weekly_feed on public.signals_weekly (exchange, signal_date desc, symbol, signal_type);
analyze public.signals;
analyze public.signals_weekly;
