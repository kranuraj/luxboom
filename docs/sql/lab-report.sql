-- Lab report for Claude: a read-only summary of Admin → Lab (forward test and backtest).
-- Changes nothing. Run it in Supabase → SQL Editor, then copy the one result cell into the chat.
with p as (
  select k.day, k.kind, k.lens, k.key, h.h, h.r, h.x, k.mfe, k.mae,
         coalesce((k.context->>'backfilled')::boolean, false) as back,
         coalesce(k.context->>'mood', '?') as mood,
         coalesce((k.context->>'rsHigh')::boolean, false) as rs_high,
         coalesce((k.context->>'tight')::boolean, false) as tight
  from public.lab_picks k
  cross join lateral (values (1, k.r1, k.x1), (5, k.r5, k.x5), (10, k.r10, k.x10), (20, k.r20, k.x20)) h(h, r, x)
  where h.r is not null
), b as (
  select kind, day, h, r from p where lens = 'baseline'
), e as (  -- edge: the pick's return over that day's average theme stock
  select p.*, p.r - b.r as edge
  from p join b using (kind, day, h) where p.lens <> 'baseline'
), d as (  -- one figure per day, so a day with many picks doesn't count many times
  select kind, lens, h, back, day, avg(edge) as edge from e group by 1, 2, 3, 4, 5
), lens as (
  select kind, lens, h, back, count(*) n, count(distinct day) days,
         round(avg(r), 2) avg, round(avg(x), 2) nifty, round(avg(edge), 2) edge,
         round((percentile_cont(0.5) within group (order by edge))::numeric, 2) med,
         round(100.0 * avg((edge > 0)::int), 0) beat, round(avg(mfe), 1) mfe, round(avg(mae), 1) mae
  from e group by 1, 2, 3, 4
), daily as (
  select kind, lens, h, back, round(avg(edge), 2) edge, round(stddev_samp(edge), 2) sd, round(100.0 * avg((edge > 0)::int), 0) beat
  from d group by 1, 2, 3, 4
)
select jsonb_build_object(
  'days', (select jsonb_build_array(min(day), max(day), count(distinct day)) from public.lab_picks),
  'live_days', (select jsonb_build_array(min(day), max(day), count(distinct day)) from public.lab_picks where not coalesce((context->>'backfilled')::boolean, false)),
  'lens_cols', 'kind,lens,sessions,backfilled,picks,days,avg,over_nifty,edge,median_edge,beat%,mfe,mae,day_edge,day_sd,day_beat%',
  'lens', (select jsonb_agg(jsonb_build_array(l.kind, l.lens, l.h, l.back, n, days, l.avg, nifty, l.edge, med, l.beat, mfe, mae, y.edge, y.sd, y.beat) order by l.kind, l.lens, l.back, l.h)
           from lens l join daily y using (kind, lens, h, back)),
  'baseline', (select jsonb_agg(jsonb_build_array(kind, h, n, a, x) order by kind, h)
               from (select kind, h, count(*) n, round(avg(r), 2) a, round(avg(x), 2) x from p where lens = 'baseline' group by 1, 2) t),
  'mood_10', (select jsonb_agg(jsonb_build_array(kind, lens, mood, n, edge) order by kind, lens, mood)
              from (select kind, lens, mood, count(*) n, round(avg(edge), 2) edge from e where h = 10 group by 1, 2, 3) t),
  'month_10', (select jsonb_agg(jsonb_build_array(kind, lens, m, n, edge) order by kind, lens, m)
               from (select kind, lens, to_char(day, 'YYYY-MM') m, count(*) n, round(avg(edge), 2) edge from e where h = 10 group by 1, 2, 3) t),
  'stock_flags_10', (select jsonb_agg(jsonb_build_array(lens, rs_high, tight, n, edge) order by lens, rs_high, tight)
                     from (select lens, rs_high, tight, count(*) n, round(avg(edge), 2) edge from e where h = 10 and kind = 'stock' group by 1, 2, 3) t),
  'backtest', (select jsonb_agg(jsonb_build_object('s', setup, 'e', entry_kind, 'at', run_at::date, 'events', breakouts, 'stats', stats) order by setup, entry_kind) from public.backtest_runs)
)::text as lab_report;
