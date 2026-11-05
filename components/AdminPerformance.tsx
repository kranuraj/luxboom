"use client";

import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TableLoader } from "@/components/TableLoader";
import { shortDate } from "@/lib/dates";
import {
  PERF_COHORTS,
  PERF_HORIZONS,
  PERF_MARKETS,
  PERF_MIN_N,
  PERF_MIN_WEEKS,
  VERDICT_LABEL,
  quarters,
  verdict,
  type PerfFeed,
  type PerfMonth,
  type PerfMarket,
  type PerfStats,
  type PerfView,
} from "@/lib/performance";
import { samplePerformance } from "@/lib/sample-performance";
import { createClient } from "@/lib/supabase/client";

const signed = (n: number | null | undefined, places = 1) =>
  n == null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(places)}%`;
const toneOf = (n: number | null | undefined) => (n == null || n === 0 ? "flat" : n > 0 ? "up" : "down");

const stamp = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });

/** Admin → Performance: how each strategy and filter did afterwards, by period and market. */
export function AdminPerformance({ demo }: { demo: boolean }) {
  const [feed, setFeed] = useState<PerfFeed | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [strategy, setStrategy] = useState("dot");
  const [trackId, setTrackId] = useState("all");
  const [view, setView] = useState<PerfView>("horizon");
  const [period, setPeriod] = useState("1M");
  const [market, setMarket] = useState<PerfMarket>("all");

  const load = useCallback(async () => {
    if (demo) {
      setFeed(samplePerformance());
      return;
    }
    setError(null);
    const { data, error: e } = await createClient().from("perf_feed").select("data").eq("exchange", "NSE").maybeSingle();
    if (e) {
      setError("Couldn't load the performance readings. Run supabase/performance.sql in Supabase if you haven't yet.");
      setFeed(null);
      return;
    }
    setFeed((data?.data as PerfFeed | undefined) ?? null);
  }, [demo]);

  useEffect(() => {
    void load();
  }, [load]);

  const periods = view === "since" ? PERF_COHORTS : PERF_HORIZONS;
  const shownPeriod = periods.includes(period) ? period : periods[1];
  const segments = useMemo(() => feed?.strategies.find((s) => s.id === strategy)?.segments ?? [], [feed, strategy]);
  const lift = (s: PerfStats | null) => (s && s.base != null ? s.mean - s.base : null);
  // "All signals" first, then trustworthy filters by edge over all stocks (best first), then the too-few ones.
  const rows = segments
    .map((s) => {
      const stats = s.cells[market]?.[view]?.[shownPeriod] ?? null;
      return { ...s, stats, verdict: verdict(stats, s.monthly) };
    })
    .sort((a, b) =>
      a.id === "all"
        ? -1
        : b.id === "all"
          ? 1
          : Number(a.verdict === "few") - Number(b.verdict === "few") || (lift(b.stats) ?? -1e9) - (lift(a.stats) ?? -1e9),
    );
  const baseline = rows.find((r) => r.id === "all")?.stats ?? null;
  const best = rows.find((r) => r.id !== "all" && r.verdict !== "few" && r.verdict !== "none");
  const track = segments.find((s) => s.id === trackId) ?? segments[0];

  return (
    <section className="admin-panel perf" aria-labelledby="perf-title">
      <div className="terms-admin-head">
        <div>
          <h2 id="perf-title">Performance</h2>
          <p className="admin-hint">
            How each strategy did after the signal, for spotting patterns. Rebuilt after every NSE scan
            {feed?.updatedAt ? ` · updated ${stamp.format(new Date(feed.updatedAt))}` : ""}
            {feed?.from ? ` · signals since ${shortDate(feed.from)}` : ""}.
          </p>
        </div>
        <button type="button" className="button" onClick={() => void load()}>
          <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}

      <div className="perf-controls">
        <div className="chips" role="group" aria-label="Strategy">
          {(feed?.strategies ?? []).map((s) => (
            <button key={s.id} type="button" className="chip" aria-pressed={strategy === s.id} onClick={() => setStrategy(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="View">
          <button type="button" className="chip" aria-pressed={view === "horizon"} onClick={() => setView("horizon")} title="Every signal old enough, measured exactly this long after it">
            After
          </button>
          <button type="button" className="chip" aria-pressed={view === "since"} onClick={() => setView("since")} title="Signals from this recent period, measured up to today">
            Recent
          </button>
          <span className="chip-sep" aria-hidden="true" />
          {periods.map((p) => (
            <button key={p} type="button" className="chip" aria-pressed={shownPeriod === p} onClick={() => setPeriod(p)}>
              {p}
            </button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Market">
          {PERF_MARKETS.map(([m, label]) => (
            <button key={m} type="button" className="chip" aria-pressed={market === m} onClick={() => setMarket(m)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <p className="perf-read">
        {view === "horizon"
          ? `Every signal old enough, measured ${shownPeriod} after the signal day's close.`
          : `Signals from the last ${shownPeriod}, measured from the signal day's close up to today.`}
        {market !== "all" && ` Only signals given while the market was in ${PERF_MARKETS.find(([m]) => m === market)![1].toLowerCase()}.`}
        {best && baseline && (
          <>
            {" "}
            <strong>
              Best filter: {best.label}, {signed(lift(best.stats))} vs all stocks, beat Nifty {best.stats!.beat}% of the time
            </strong>{" "}
            (all signals: {baseline.beat}%).
          </>
        )}
      </p>

      {feed === undefined ? (
        <TableLoader label="Loading performance" />
      ) : !feed ? (
        !error && <p className="quiet">No readings yet. They appear after the next NSE scan.</p>
      ) : (
        <>
          <div className="terms-log-scroll">
            <table className="terms-log perf-table">
              <caption className="sr-only">
                {segments.length} filters, {view === "horizon" ? `after ${shownPeriod}` : `signals in the last ${shownPeriod}`}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Filter</th>
                  <th scope="col">Verdict</th>
                  <th scope="col" className="right">Signals</th>
                  <th scope="col" className="right" title="Different weeks the signals came from">
                    Weeks
                  </th>
                  <th scope="col">Went up</th>
                  <th scope="col" className="right">Beat Nifty</th>
                  <th scope="col" className="right">Median</th>
                  <th scope="col" className="right">Average</th>
                  <th scope="col" className="right" title="Average return minus all NSE stocks' average over the same dates">
                    vs all stocks
                  </th>
                  <th scope="col" className="right" title="Median best move along the way">
                    Best
                  </th>
                  <th scope="col" className="right" title="Median worst move along the way">
                    Worst
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <PerfRow key={r.id} label={r.label} stats={r.stats} isBase={r.id === "all"} verdict={r.verdict} />
                ))}
              </tbody>
            </table>
          </div>

          {track && <TrackRecord segments={segments} track={track} onPick={setTrackId} />}

          <h3 className="perf-sub">Went up, by period</h3>
          <div className="terms-log-scroll">
            <table className="terms-log perf-matrix">
              <caption className="sr-only">Share of signals that went up, for each period</caption>
              <thead>
                <tr>
                  <th scope="col">Filter</th>
                  {periods.map((p) => (
                    <th key={p} scope="col" className="right">
                      {p}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {segments.map((s) => (
                  <tr key={s.id}>
                    <th scope="row">{s.label}</th>
                    {periods.map((p) => {
                      const st = s.cells[market]?.[view]?.[p];
                      const few = !st || st.n < PERF_MIN_N;
                      return (
                        <td key={p} className={`right num perf-heat${few ? " few" : ""}`} style={st && !few ? { ["--heat" as string]: Math.max(0, Math.min(1, (st.hit - 40) / 40)) } : undefined} title={st ? `${st.n} signals · median ${signed(st.median)}` : "No signals"}>
                          {st ? `${st.hit}%` : "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="perf-notes">
        <p>
          <strong>How it&apos;s measured.</strong> Each signal is bought at its day&apos;s close. <em>Went up</em>: higher at the end.{" "}
          <em>Beat Nifty</em>: did better than Nifty 50 over the same dates. <em>vs all stocks</em>: the average return minus the
          average of every NSE stock from the same days, so a rising market doesn&apos;t flatter a filter. <em>Best / Worst</em>: the
          typical high and low point along the way. Filters use the facts as they were on the signal day.
        </p>
        <p>
          <strong>Market</strong> is the banner on the Themes tab on the signal day: Uptrend when Nifty 50 is above its 50 and 200
          EMAs and at least half of NSE stocks are above their 50 EMA; Downtrend when Nifty is below both and under 40% are.
        </p>
        <p>
          <strong>Verdict.</strong> <em>Edge</em>: beat Nifty 55%+ of the time, +2% or more vs all stocks, {PERF_MIN_N}+ signals
          from {PERF_MIN_WEEKS}+ different weeks, and a positive edge in at least 2 of the last 3 quarters. <em>No edge</em>: no
          better than all stocks. <em>Mixed</em>: positive, but fails one test. Signals in the same week tend to move together,
          so weeks matter as much as the signal count.
        </p>
        <p>
          <strong>RS strategies</strong> use the RS tab&apos;s readings against its benchmark: BG started is the day the bullish
          background begins; RS new high and RS &gt; P count once, not again within 5 sessions; TS ↑0 and ↑60 are the Trend Score
          crossing up.
        </p>
        <p>
          <strong>Limits.</strong> Rows under {PERF_MIN_N} signals or {PERF_MIN_WEEKS} weeks are greyed: too few to trust. History comes from today&apos;s listed
          stocks, so delisted losers are missing and results look a little better than reality. FnO uses today&apos;s F&amp;O list.
          {feed?.themeFrom ? ` Theme rows and "In a strong theme" start from ${shortDate(feed.themeFrom)}, when theme history began.` : ""}{" "}
          Past results don&apos;t guarantee future ones.
        </p>
      </div>
    </section>
  );
}

function PerfRow({ label, stats: s, isBase, verdict: v }: { label: string; stats: PerfStats | null; isBase: boolean; verdict: ReturnType<typeof verdict> }) {
  const few = !s || s.n < PERF_MIN_N || (s.weeks ?? 0) < PERF_MIN_WEEKS;
  const lift = s && s.base != null ? s.mean - s.base : null;
  return (
    <tr className={`${few ? "few" : ""}${isBase ? " base" : ""}`}>
      <th scope="row">
        {label}
      </th>
      <td>
        <span className={`perf-verdict ${v}`}>{VERDICT_LABEL[v]}</span>
      </td>
      <td className="right num">{s ? s.n.toLocaleString("en-IN") : "—"}</td>
      <td className="right num">{s?.weeks ?? "—"}</td>
      <td>
        {s ? (
          <span className="perf-hit">
            <span className="perf-bar" aria-hidden="true">
              <span style={{ width: `${s.hit}%` }} />
              {s.baseHit != null && <i style={{ left: `${s.baseHit}%` }} title={`All stocks: ${s.baseHit}%`} />}
            </span>
            {s.hit}%
          </span>
        ) : (
          "—"
        )}
      </td>
      <td className="right num">{s ? `${s.beat}%` : "—"}</td>
      <td className={`right num tone-${toneOf(s?.median)}`}>{signed(s?.median)}</td>
      <td className={`right num tone-${toneOf(s?.mean)}`}>{signed(s?.mean)}</td>
      <td className={`right num tone-${toneOf(lift)}`}>{lift == null ? "—" : signed(lift)}</td>
      <td className="right num tone-up">{signed(s?.gain)}</td>
      <td className="right num tone-down">{signed(s?.drop)}</td>
    </tr>
  );
}

/** Each month's signals, 1 month later, for one filter; with "Working now?" (last 3 months vs the whole record). */
function TrackRecord({ segments, track, onPick }: { segments: { id: string; label: string; monthly?: PerfMonth[] }[]; track: { id: string; label: string; monthly?: PerfMonth[] }; onPick: (id: string) => void }) {
  const months = track.monthly ?? [];
  const weigh = (ms: PerfMonth[]) => {
    const n = ms.reduce((a, m) => a + m.n, 0);
    const withEdge = ms.filter((m) => m.edge != null);
    const en = withEdge.reduce((a, m) => a + m.n, 0);
    return n
      ? { n, beat: ms.reduce((a, m) => a + m.beat * m.n, 0) / n, edge: en ? withEdge.reduce((a, m) => a + m.edge! * m.n, 0) / en : null }
      : null;
  };
  const all = weigh(months);
  const recent = weigh(months.slice(-3));
  const better = recent && all && recent.edge != null && all.edge != null ? recent.edge - all.edge : null;
  const qs = quarters(months).slice(0, 4);
  return (
    <>
      <div className="perf-track-head">
        <h3 className="perf-sub">Monthly track record</h3>
        <label className="perf-select">
          <span className="sr-only">Filter for the track record</span>
          <select value={track.id} onChange={(e) => onPick(e.target.value)}>
            {segments.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {months.length === 0 ? (
        <p className="quiet">No month has a 1-month result yet.</p>
      ) : (
        <>
          {recent && all && (
            <p className="perf-read">
              <strong>
                Working now?{" "}
                {better == null ? "Not enough data." : better >= 1 ? "Better than usual." : better <= -1 ? "Weaker than usual." : "About as usual."}
              </strong>{" "}
              Last 3 months: beat Nifty {Math.round(recent.beat)}%, edge {signed(recent.edge)}. Whole record: {Math.round(all.beat)}%,{" "}
              {signed(all.edge)}.
              {qs.length > 0 && ` By quarter: ${qs.map((q) => `${q.q} ${signed(q.edge)}`).join(" · ")}.`}
            </p>
          )}
          <div className="terms-log-scroll perf-track">
            <table className="terms-log perf-months">
              <caption className="sr-only">{track.label}: each month&apos;s signals, measured 1 month later</caption>
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col" className="right">Signals</th>
                  <th scope="col" className="right">Went up</th>
                  <th scope="col" className="right">Beat Nifty</th>
                  <th scope="col" className="right">Median</th>
                  <th scope="col" className="right">vs all stocks</th>
                </tr>
              </thead>
              <tbody>
                {[...months].reverse().map((m) => (
                  <tr key={m.m} className={m.n < 10 ? "few" : undefined}>
                    <th scope="row">{monthLabel(m.m)}</th>
                    <td className="right num">{m.n.toLocaleString("en-IN")}</td>
                    <td className="right num perf-heat" style={{ ["--heat" as string]: Math.max(0, Math.min(1, (m.hit - 40) / 40)) }}>
                      {m.hit}%
                    </td>
                    <td className="right num">{m.beat}%</td>
                    <td className={`right num tone-${toneOf(m.median)}`}>{signed(m.median)}</td>
                    <td className={`right num tone-${toneOf(m.edge)}`}>{signed(m.edge)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

const monthFmt = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const monthLabel = (m: string) => monthFmt.format(new Date(`${m}-01T00:00:00Z`));
