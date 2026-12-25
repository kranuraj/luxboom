"use client";

import { useCallback, useEffect, useState } from "react";
import { TableLoader } from "@/components/TableLoader";
import { createClient } from "@/lib/supabase/client";

type Vs = { trades: number; net?: number; market?: number; edge?: number };
type Stats = {
  /** After costs, against the index (scanner/backtest.py, versus_market). Missing in runs before 23 Dec 2026. */
  vs?: Vs & { cost: number; months: number; months_ahead: number; older: Vs; recent: Vs & { from: string; to: string } };
  trades: number;
  open: number;
  win_rate?: number;
  avg_ret?: number;
  avg_win?: number | null;
  avg_loss?: number | null;
  profit_factor?: number | null;
  median_days?: number;
  max_dd_pts?: number;
  by_reason?: Record<string, number>;
  by_year?: Record<string, { trades: number; win_rate: number; avg_ret: number }>;
};
type Run = { setup: string; entry_kind: string; run_at: string; breakouts: number; stats: Stats };
type Trade = { setup: string; entry_kind: string; symbol: string; signal_date: string; entry_date: string; entry: number; exit_date: string; exit: number; ret: number; days: number; reason: string };

const ENTRY: Record<string, { label: string; note: string }> = {
  next_open: { label: "Next day's open", note: "Bought at the open after the breakout (baseline)" },
  ema10: { label: "Back to 10 EMA", note: "Bought when price came back to the 10 EMA" },
  ema1020: { label: "Between 10 and 20 EMA", note: "Bought at the middle of the 10 and 20 EMA" },
  ema20: { label: "Back to 20 EMA", note: "Bought when price came back to the 20 EMA" },
};
const ORDER = Object.keys(ENTRY);
const SETUP: Record<string, { label: string; note: string; events: string }> = {
  gd: { label: "GD Breakout", note: "The purple candle. Stop and cancel level: the GD candle's low.", events: "GD Breakouts" },
  lux: { label: "LuxSuper breakout", note: "The first close above the LuxSuper top (47 EMA of the highs). Stop and cancel level: that candle's low.", events: "LuxSuper breakouts" },
  gd_lux: { label: "GD Breakout + LuxSuper", note: "A GD Breakout whose candle also closes above the LuxSuper top.", events: "GD Breakouts above LuxSuper" },
  dot_lux: { label: "Green dot + LuxSuper", note: "A green dot whose candle closes above the LuxSuper top. Stop and cancel level: the dot candle's low.", events: "green dots above LuxSuper" },
};
const REASON: Record<string, string> = { stop: "Stop", trend: "Below 50 EMA", time: "60 days", open: "Still open" };

const pct = (v: number | null | undefined, sign = true) => (v == null ? "—" : `${sign && v > 0 ? "+" : ""}${v.toFixed(2)}%`);
const tone = (v: number | null | undefined) => (v == null ? "" : v > 0 ? "up" : v < 0 ? "down" : "");

const DEMO: Omit<Run, "setup">[] = [
  { entry_kind: "next_open", run_at: "2026-12-11T14:10:00Z", breakouts: 3120, stats: { trades: 3080, open: 40, win_rate: 38.2, avg_ret: 1.42, avg_win: 9.8, avg_loss: -3.7, profit_factor: 1.63, median_days: 9, max_dd_pts: -210.4, by_reason: { stop: 1210, trend: 1640, time: 230 }, vs: { trades: 1, net: 0.97, market: 0.4, edge: 0.57, cost: 0.45, months: 32, months_ahead: 19, older: { trades: 1, net: 1.1, edge: 0.71 }, recent: { trades: 1, net: 0.2, edge: 0.22, from: "2025-08-23", to: "2026-08-23" } } } },
  { entry_kind: "ema10", run_at: "2026-12-11T14:10:00Z", breakouts: 3120, stats: { trades: 1950, open: 30, win_rate: 41.5, avg_ret: 1.88, avg_win: 9.1, avg_loss: -3.2, profit_factor: 1.98, median_days: 10, max_dd_pts: -150.2, by_reason: { stop: 700, trend: 1100, time: 150 }, vs: { trades: 1, net: 1.43, market: 0.4, edge: 1.03, cost: 0.45, months: 32, months_ahead: 22, older: { trades: 1, net: 1.1, edge: 1.31 }, recent: { trades: 1, net: 0.2, edge: 0.38, from: "2025-08-23", to: "2026-08-23" } } } },
  { entry_kind: "ema1020", run_at: "2026-12-11T14:10:00Z", breakouts: 3120, stats: { trades: 1520, open: 22, win_rate: 42.3, avg_ret: 2.01, avg_win: 8.9, avg_loss: -3.0, profit_factor: 2.11, median_days: 11, max_dd_pts: -120.8, by_reason: { stop: 520, trend: 880, time: 120 }, vs: { trades: 1, net: 1.56, market: 0.4, edge: 1.16, cost: 0.45, months: 32, months_ahead: 21, older: { trades: 1, net: 1.1, edge: 1.62 }, recent: { trades: 1, net: 0.2, edge: -0.14, from: "2025-08-23", to: "2026-08-23" } } } },
  { entry_kind: "ema20", run_at: "2026-12-11T14:10:00Z", breakouts: 3120, stats: { trades: 1100, open: 15, win_rate: 40.1, avg_ret: 1.74, avg_win: 8.6, avg_loss: -3.1, profit_factor: 1.85, median_days: 11, max_dd_pts: -98.1, by_reason: { stop: 410, trend: 610, time: 80 }, vs: { trades: 1, net: 1.29, market: 0.4, edge: 0.89, cost: 0.45, months: 32, months_ahead: 20, older: { trades: 1, net: 1.1, edge: 0.95 }, recent: { trades: 1, net: 0.2, edge: 0.41, from: "2025-08-23", to: "2026-08-23" } } } },
];

const DEMO_ALL: Run[] = ["gd", "lux", "gd_lux", "dot_lux"].flatMap((setup, k) => DEMO.map((r) => ({ ...r, setup, breakouts: Math.round(r.breakouts / (k + 1)) })));

/** Admin → Lab → Backtest: how past GD Breakouts would have traded, for each entry style. */
export function AdminBacktest({ demo }: { demo: boolean }) {
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [pick, setPick] = useState("ema10");
  const [setup, setSetup] = useState("gd");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (demo) return setRuns(DEMO_ALL);
    setError(null);
    const supabase = createClient();
    const { data, error: e } = await supabase.from("backtest_runs").select("setup, entry_kind, run_at, breakouts, stats");
    if (e) {
      setRuns([]);
      setError("Couldn't load the backtest. Run supabase/backtest.sql if you haven't.");
      return;
    }
    setRuns(((data ?? []) as Run[]).sort((a, b) => ORDER.indexOf(a.entry_kind) - ORDER.indexOf(b.entry_kind)));
  }, [demo]);
  useEffect(() => void load(), [load]);

  useEffect(() => {
    if (demo) return;
    let live = true;
    createClient()
      .from("backtest_trades")
      .select("setup, entry_kind, symbol, signal_date, entry_date, entry, exit_date, exit, ret, days, reason")
      .eq("setup", setup)
      .eq("entry_kind", pick)
      .order("entry_date", { ascending: false })
      .limit(50)
      .then(({ data }) => live && setTrades((data ?? []) as Trade[]));
    return () => {
      live = false;
    };
  }, [pick, setup, demo]);

  const rows = (runs ?? []).filter((r) => r.setup === setup);
  const chosen = rows.find((r) => r.entry_kind === pick);
  const vsRows = rows.flatMap((r) => (r.stats.vs ? [{ entry_kind: r.entry_kind, vs: r.stats.vs }] : []));
  const bestOlder = vsRows.reduce<(typeof vsRows)[number] | null>((b, r) => ((r.vs.older.edge ?? -99) > (b?.vs.older.edge ?? -99) ? r : b), null)?.entry_kind;
  return (
    <section className="admin-panel lab" aria-labelledby="bt-title" style={{ marginTop: 40 }}>
      <div className="terms-admin-head">
        <div>
          <h2 id="bt-title">Backtest</h2>
          <p className="admin-hint">
            Every setup over three years of NSE candles, traded four ways. Pullback orders wait up to 15 sessions and are
            cancelled if a close goes below the 50 EMA or the setup candle&apos;s low first. Exit: the stop (the higher of that
            candle&apos;s low and 8% below the entry), the first close below the 50 EMA (sold next open), or 60 sessions. Returns
            are per trade. Refreshed by the Friday evening scan.
          </p>
        </div>
      </div>

      {error && <p className="notice" role="status">{error}</p>}
      {runs === null ? (
        <TableLoader label="Loading the backtest" />
      ) : runs.length === 0 ? (
        !error && <p className="quiet">No backtest yet. The Friday evening scan fills this in (or run the scan by hand with Backtest ticked).</p>
      ) : (
        <>
          <div className="segmented" role="group" aria-label="Setup" style={{ flexWrap: "wrap", marginBottom: 10 }}>
            {Object.entries(SETUP).map(([k, v]) => (
              <button key={k} type="button" aria-pressed={setup === k} onClick={() => setSetup(k)}>
                {v.label}
              </button>
            ))}
          </div>
          <p className="admin-hint">{SETUP[setup].note}</p>
          <p className="lab-meta">
            {(rows[0]?.breakouts ?? 0).toLocaleString("en-IN")} {SETUP[setup].events} · run {new Date(runs[0].run_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
          </p>
          <div className="terms-log-scroll">
            <table className="terms-log lab-table">
              <thead>
                <tr>
                  <th scope="col">Entry</th>
                  <th scope="col" className="num">Trades</th>
                  <th scope="col" className="num">Win rate</th>
                  <th scope="col" className="num">Avg trade</th>
                  <th scope="col" className="num">Avg win</th>
                  <th scope="col" className="num">Avg loss</th>
                  <th scope="col" className="num">Profit factor</th>
                  <th scope="col" className="num">Median days</th>
                  <th scope="col" className="num">Worst run</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.entry_kind} aria-selected={r.entry_kind === pick} onClick={() => setPick(r.entry_kind)} style={{ cursor: "pointer" }}>
                    <td className="nowrap" title={ENTRY[r.entry_kind]?.note}>
                      <strong>{ENTRY[r.entry_kind]?.label ?? r.entry_kind}</strong>
                    </td>
                    <td className="num">{r.stats.trades.toLocaleString("en-IN")}</td>
                    <td className="num">{r.stats.win_rate == null ? "—" : `${r.stats.win_rate.toFixed(1)}%`}</td>
                    <td className={`num ${tone(r.stats.avg_ret)}`}>{pct(r.stats.avg_ret)}</td>
                    <td className="num up">{pct(r.stats.avg_win)}</td>
                    <td className="num down">{pct(r.stats.avg_loss)}</td>
                    <td className="num">{r.stats.profit_factor?.toFixed(2) ?? "—"}</td>
                    <td className="num">{r.stats.median_days ?? "—"}</td>
                    <td className="num down">{r.stats.max_dd_pts == null ? "—" : `${r.stats.max_dd_pts.toFixed(0)} pts`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="admin-hint">
            Profit factor: total gains ÷ total losses (above 1 makes money). Worst run: the deepest fall, in % points, if every
            trade were taken one after another at the same size. Tap a row for its trades. These figures are before costs.
          </p>

          {vsRows.length > 0 && (
            <>
              <h3 className="lab-sub">{SETUP[setup].label} · after costs, against the market</h3>
              <div className="terms-log-scroll">
                <table className="terms-log lab-table">
                  <thead>
                    <tr>
                      <th scope="col">Entry</th>
                      <th scope="col" className="num">After costs</th>
                      <th scope="col" className="num">Market</th>
                      <th scope="col" className="num">Edge</th>
                      <th scope="col" className="num">Months ahead</th>
                      <th scope="col" className="num">Edge, older years</th>
                      <th scope="col" className="num">Edge, latest year</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vsRows.map(({ entry_kind, vs }) => (
                      <tr key={entry_kind}>
                        <td className="nowrap">
                          <strong>{ENTRY[entry_kind]?.label ?? entry_kind}</strong>
                          {entry_kind === bestOlder && <span className="lab-note">Best on the older years</span>}
                        </td>
                        <td className={`num ${tone(vs.net)}`}>{pct(vs.net)}</td>
                        <td className="num">{pct(vs.market)}</td>
                        <td className={`num ${tone(vs.edge)}`}>{pct(vs.edge)}</td>
                        <td className="num">{vs.months_ahead} of {vs.months}</td>
                        <td className={`num ${tone(vs.older.edge)}`}>{pct(vs.older.edge)}</td>
                        <td className={`num ${tone(vs.recent.edge)}`}>{pct(vs.recent.edge)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="admin-hint">
                Costs: {vsRows[0].vs.cost}% per trade for buying and selling (taxes and charges, plus a slightly worse price). Market:
                the Strength list&apos;s index over the same days. Edge: what is left after both. Trust an entry only if it beats the market in
                well over half the months and its edge holds in the latest year ({vsRows[0].vs.recent.from} to {vsRows[0].vs.recent.to}; newer
                signals are left out while their trades finish). Only stocks listed today are tested, so real results would be a little lower.
              </p>
            </>
          )}

          {chosen?.stats.by_year && (
            <>
              <h3 className="lab-sub">{SETUP[setup].label} · {ENTRY[pick]?.label} · by year</h3>
              <div className="terms-log-scroll">
                <table className="terms-log lab-table">
                  <thead>
                    <tr>
                      <th scope="col">Year</th>
                      <th scope="col" className="num">Trades</th>
                      <th scope="col" className="num">Win rate</th>
                      <th scope="col" className="num">Avg trade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(chosen.stats.by_year).map(([y, s]) => (
                      <tr key={y}>
                        <td>{y}</td>
                        <td className="num">{s.trades}</td>
                        <td className="num">{s.win_rate.toFixed(1)}%</td>
                        <td className={`num ${tone(s.avg_ret)}`}>{pct(s.avg_ret)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {trades.length > 0 && (
            <>
              <h3 className="lab-sub">{SETUP[setup].label} · {ENTRY[pick]?.label} · latest 50 trades</h3>
              <div className="terms-log-scroll">
                <table className="terms-log lab-table">
                  <thead>
                    <tr>
                      <th scope="col">Stock</th>
                      <th scope="col">Breakout</th>
                      <th scope="col">Bought</th>
                      <th scope="col" className="num">Entry</th>
                      <th scope="col">Sold</th>
                      <th scope="col" className="num">Exit</th>
                      <th scope="col" className="num">Return</th>
                      <th scope="col" className="num">Days</th>
                      <th scope="col">Why sold</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trades.map((t) => (
                      <tr key={`${t.symbol}-${t.signal_date}`}>
                        <td className="nowrap"><strong>{t.symbol}</strong></td>
                        <td className="nowrap">{t.signal_date}</td>
                        <td className="nowrap">{t.entry_date}</td>
                        <td className="num">{Number(t.entry).toFixed(2)}</td>
                        <td className="nowrap">{t.exit_date}</td>
                        <td className="num">{Number(t.exit).toFixed(2)}</td>
                        <td className={`num ${tone(Number(t.ret))}`}>{pct(Number(t.ret))}</td>
                        <td className="num">{t.days}</td>
                        <td className="nowrap">{REASON[t.reason] ?? t.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
