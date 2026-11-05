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
  type PerfFeed,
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
  const [strategy, setStrategy] = useState<"dot" | "breakout" | "themes">("dot");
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
  const rows = segments.map((s) => ({ ...s, stats: s.cells[market]?.[view]?.[shownPeriod] ?? null }));
  const baseline = rows.find((r) => r.id === "all")?.stats ?? null;
  const best = [...rows]
    .filter((r) => r.id !== "all" && r.stats && r.stats.n >= PERF_MIN_N)
    .sort((a, b) => b.stats!.beat - a.stats!.beat)[0];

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
              Best filter: {best.label} beat Nifty {best.stats!.beat}% of the time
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
                  <th scope="col" className="right">Signals</th>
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
                  <PerfRow key={r.id} label={r.label} stats={r.stats} isBase={r.id === "all"} />
                ))}
              </tbody>
            </table>
          </div>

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
          <strong>Limits.</strong> Rows under {PERF_MIN_N} signals are greyed: too few to trust. History comes from today&apos;s listed
          stocks, so delisted losers are missing and results look a little better than reality. FnO uses today&apos;s F&amp;O list.
          {feed?.themeFrom ? ` Theme rows and "In a strong theme" start from ${shortDate(feed.themeFrom)}, when theme history began.` : ""}{" "}
          Past results don&apos;t guarantee future ones.
        </p>
      </div>
    </section>
  );
}

function PerfRow({ label, stats: s, isBase }: { label: string; stats: PerfStats | null; isBase: boolean }) {
  const few = !s || s.n < PERF_MIN_N;
  const lift = s && s.base != null ? s.mean - s.base : null;
  return (
    <tr className={`${few ? "few" : ""}${isBase ? " base" : ""}`}>
      <th scope="row">
        {label}
        {s && few && <span className="perf-few">few</span>}
      </th>
      <td className="right num">{s ? s.n.toLocaleString("en-IN") : "—"}</td>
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
