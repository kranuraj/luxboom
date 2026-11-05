"use client";

import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { TableLoader } from "@/components/TableLoader";
import { shortDate } from "@/lib/dates";
import { PERF_MARKETS, type ComboStats, type PerfFeed, type PerfMarket, type SetupFeed, type SetupLive, type SetupResearch, type SetupStats } from "@/lib/performance";
import { samplePerformance } from "@/lib/sample-performance";
import { createClient } from "@/lib/supabase/client";

const signed = (n: number | null | undefined, places = 1) =>
  n == null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(places)}%`;
const tvUrl = (s: string) => `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(`NSE:${s}`)}`;
const STAGE: Record<SetupLive["stage"], string> = { entry: "Bounce: entry", bounce: "At the retest", retest: "Waiting for retest" };
const MIN_TRADES = 30;

/** Admin → Strategy: the owner's Green Dot → breakout → retest → bounce strategy, tested and live. */
export function AdminStrategy({ demo }: { demo: boolean }) {
  const [feed, setFeed] = useState<PerfFeed | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [market, setMarket] = useState<PerfMarket>("all");
  const [onlyBest, setOnlyBest] = useState(true);

  const load = useCallback(async () => {
    if (demo) {
      setFeed(samplePerformance());
      return;
    }
    setError(null);
    const { data, error: e } = await createClient().from("perf_feed").select("data").eq("exchange", "NSE").maybeSingle();
    if (e) {
      setError("Couldn't load the strategy readings.");
      setFeed(null);
      return;
    }
    setFeed((data?.data as PerfFeed | undefined) ?? null);
  }, [demo]);

  useEffect(() => {
    void load();
  }, [load]);

  const setup: SetupFeed | undefined = feed?.setup;
  const live = (setup?.live ?? []).filter((x) => !onlyBest || (x.strong && x.tags.rs));
  const base = setup?.filters.find((f) => f.id === "all")?.cells[market] ?? null;

  return (
    <section className="admin-panel perf" aria-labelledby="strategy-title">
      <div className="terms-admin-head">
        <div>
          <h2 id="strategy-title">Strategy</h2>
          <p className="admin-hint">
            Green Dot → GD Breakout → retest of the 10/20 EMA → bounce. Tested over the last 2 years and matched on today&apos;s
            stocks, rebuilt after every NSE scan. For testing: decide on the rules once the numbers are in.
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

      {feed === undefined ? (
        <TableLoader label="Loading the strategy" />
      ) : !setup ? (
        !error && <p className="quiet">No readings yet. They appear after the next NSE scan.</p>
      ) : (
        <>
          <div className="perf-track-head">
            <h3 className="perf-sub">Today&apos;s matches</h3>
            <button type="button" className="chip" aria-pressed={onlyBest} onClick={() => setOnlyBest((v) => !v)}>
              Strong theme + RS only
            </button>
          </div>
          {live.length === 0 ? (
            <p className="quiet">{onlyBest ? "No setup in a strong theme with RS right now." : "No setups in progress right now."}</p>
          ) : (
            <div className="terms-log-scroll">
              <table className="terms-log perf-table setup-live">
                <caption className="sr-only">{live.length} setups in progress</caption>
                <thead>
                  <tr>
                    <th scope="col">Stock</th>
                    <th scope="col">Stage</th>
                    <th scope="col">Theme</th>
                    <th scope="col">RS</th>
                    <th scope="col">Breakout</th>
                    <th scope="col" className="right">
                      Close
                    </th>
                    <th scope="col" className="right" title="Entry price, or the price to close above for the entry">
                      Entry / trigger
                    </th>
                    <th scope="col" className="right" title="Stop: the Green Dot candle's low">
                      Stop
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {live.map((x) => (
                    <tr key={`${x.symbol}-${x.breakout}`}>
                      <th scope="row">
                        <a className="theme-symbol" href={tvUrl(x.symbol)} target="_blank" rel="noopener noreferrer">
                          {x.symbol}
                        </a>
                      </th>
                      <td>
                        <span className={`setup-stage ${x.stage}`}>{STAGE[x.stage]}</span>
                        {x.stage === "entry" && x.entryDay && <span className="setup-when"> {shortDate(x.entryDay)}</span>}
                      </td>
                      <td>
                        {x.theme ?? "—"}
                        {x.strong && <span className="early-why theme">Strong</span>}
                      </td>
                      <td>
                        <span className="early-reasons">
                          {x.tags.bg && <span className="early-why">BG</span>}
                          {x.tags.near && <span className="early-why">RS high</span>}
                          {x.tags.before && <span className="early-why">RS &gt; P</span>}
                          {!x.tags.rs && "—"}
                        </span>
                      </td>
                      <td className="nowrap">{shortDate(x.breakout)}</td>
                      <td className="right num">{x.close.toLocaleString("en-IN")}</td>
                      <td className="right num">{x.entry != null ? x.entry.toLocaleString("en-IN") : x.trigger != null ? `> ${x.trigger.toLocaleString("en-IN")}` : "—"}</td>
                      <td className="right num">
                        {x.stop != null ? x.stop.toLocaleString("en-IN") : "—"}
                        {x.risk != null && <span className="setup-when"> ({signed(x.risk)})</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {setup.research && <BestCombos research={setup.research} />}

          <div className="perf-track-head">
            <h3 className="perf-sub">Which version wins</h3>
            <div className="chips" role="group" aria-label="Market">
              {PERF_MARKETS.map(([m, label]) => (
                <button key={m} type="button" className="chip" aria-pressed={market === m} onClick={() => setMarket(m)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="terms-log-scroll">
            <table className="terms-log perf-table">
              <caption className="sr-only">The strategy with each filter</caption>
              <thead>
                <tr>
                  <th scope="col">Your setup, plus…</th>
                  <th scope="col" className="right">Trades</th>
                  <th scope="col" className="right">Weeks</th>
                  <th scope="col" className="right" title="Median highest point from the entry before the stop or a close below the 20 EMA">
                    Max gain
                  </th>
                  <th scope="col" className="right">Reached +10%</th>
                  <th scope="col" className="right">Reached +20%</th>
                  <th scope="col" className="right" title="Median dip below the entry before the peak">
                    Dip first
                  </th>
                  <th scope="col" className="right" title="Median sessions from entry to peak">
                    Days to peak
                  </th>
                  <th scope="col" className="right" title="Median distance from entry to the stop (Green Dot low)">
                    Risk
                  </th>
                  <th scope="col" className="right" title="Median max gain ÷ risk">
                    Reward : risk
                  </th>
                  <th scope="col" className="right" title="Closed trades: % that hit the stop">
                    Stopped
                  </th>
                  <th scope="col" className="right" title="Closed trades: median result at the exit (stop or close below the 20 EMA)">
                    At exit
                  </th>
                </tr>
              </thead>
              <tbody>
                {setup.filters.map((f) => (
                  <SetupRow key={f.id} label={f.label} s={f.cells[market]} base={f.id === "all" ? null : base} isBase={f.id === "all"} />
                ))}
              </tbody>
            </table>
          </div>

          <div className="perf-notes">
            <p>
              <strong>Rules.</strong> After a GD Breakout, the low touches the 10 or 20 EMA within {setup.rules.retestWithin} sessions;
              the entry is the close of the first candle that closes above the retest candle&apos;s high (within{" "}
              {setup.rules.bounceWithin} sessions). Cancelled by a close below the 50 EMA or the Green Dot candle&apos;s low first.
              The trade ends at the stop (the Green Dot candle&apos;s low) or the first close below the 20 EMA.
            </p>
            <p>
              <strong>Max gain</strong> is the highest point before the trade ends: what was there to take, not what an exit rule
              would have kept. <em>At exit</em> is what holding to the stop or the 20 EMA close gave. <em>RS (any)</em>: bullish
              background on, the RS line within 5% of its 52-week high (vs Nifty 50), or RS &gt; P in the last{" "}
              {setup.rules.rsBeforeWithin} sessions. <em>Strong theme</em> in the past: the theme&apos;s 1-month lead over Nifty
              grew over the week (as Emerging / Leading); today&apos;s matches use today&apos;s theme states.
            </p>
            <p>
              Rows under {MIN_TRADES} trades are greyed: too few to trust. Delisted stocks are missing from the history, so results
              look a little better than reality. Past results don&apos;t guarantee future ones; for study, not a recommendation.
            </p>
          </div>
        </>
      )}
    </section>
  );
}

function SetupRow({ label, s, base, isBase }: { label: string; s: SetupStats | null; base: SetupStats | null; isBase: boolean }) {
  const few = !s || s.n < MIN_TRADES;
  const better = (v: number | null | undefined, b: number | null | undefined, higher = true) =>
    v == null || b == null || few ? "" : (higher ? v > b : v < b) ? " better" : v === b ? "" : " worse";
  return (
    <tr className={`${few ? "few" : ""}${isBase ? " base" : ""}`}>
      <th scope="row">{label}</th>
      <td className="right num">{s ? s.n.toLocaleString("en-IN") : "—"}</td>
      <td className="right num">{s?.weeks ?? "—"}</td>
      <td className={`right num${better(s?.gain, base?.gain)}`}>{signed(s?.gain)}</td>
      <td className={`right num${better(s?.hit10, base?.hit10)}`}>{s ? `${s.hit10}%` : "—"}</td>
      <td className={`right num${better(s?.hit20, base?.hit20)}`}>{s ? `${s.hit20}%` : "—"}</td>
      <td className="right num">{signed(s?.dip)}</td>
      <td className="right num">{s?.days ?? "—"}</td>
      <td className="right num">{signed(s?.risk)}</td>
      <td className={`right num${better(s?.rr, base?.rr)}`}>{s?.rr == null ? "—" : `${s.rr.toFixed(1)}×`}</td>
      <td className={`right num${better(s?.stopped, base?.stopped, false)}`}>{s?.stopped == null ? "—" : `${s.stopped}%`}</td>
      <td className={`right num${better(s?.exit, base?.exit)}`}>{signed(s?.exit)}</td>
    </tr>
  );
}

/** The combination search: entry facts that made money in both halves of the record, best weaker half first. */
function BestCombos({ research: r }: { research: SetupResearch }) {
  const row = (label: string, c: ComboStats, isBase = false) => (
    <tr key={label} className={isBase ? "base" : undefined}>
      <th scope="row">{label}</th>
      <td className="right num">{c.n.toLocaleString("en-IN")}</td>
      <td className="right num">{c.weeks}</td>
      <td className={`right num${!isBase && r.base && c.exit > r.base.exit ? " better" : ""}`}>{signed(c.exit, 2)}</td>
      <td className="right num">{signed(c.exitFirst, 2)}</td>
      <td className="right num">{signed(c.exitSecond, 2)}</td>
      <td className="right num">{c.win}%</td>
      <td className="right num">{signed(c.gain)}</td>
      <td className="right num">{c.hit10}%</td>
      <td className="right num">{c.stopped}%</td>
    </tr>
  );
  return (
    <>
      <h3 className="perf-sub">Best combinations</h3>
      <p className="perf-read">
        {r.tested ? `${r.tested.toLocaleString("en-IN")} combinations of 1–3 entry facts tested. ` : ""}
        Kept only if the average result at exit was positive both before and after {shortDate(r.split)}; ranked by the weaker of
        the two, so one lucky stretch can&apos;t carry a combination.
      </p>
      {r.top.length === 0 ? (
        <p className="quiet">No combination passed both halves yet.</p>
      ) : (
        <div className="terms-log-scroll">
          <table className="terms-log perf-table">
            <caption className="sr-only">Best combinations</caption>
            <thead>
              <tr>
                <th scope="col">Combination</th>
                <th scope="col" className="right">Trades</th>
                <th scope="col" className="right">Weeks</th>
                <th scope="col" className="right" title="Average result at exit: the stop or the first close below the 20 EMA">
                  Avg at exit
                </th>
                <th scope="col" className="right">Before {shortDate(r.split)}</th>
                <th scope="col" className="right">After</th>
                <th scope="col" className="right">Won</th>
                <th scope="col" className="right">Max gain</th>
                <th scope="col" className="right">Reached +10%</th>
                <th scope="col" className="right">Stopped</th>
              </tr>
            </thead>
            <tbody>
              {r.base && row("Setup only (every closed trade)", r.base, true)}
              {r.top.slice(0, 15).map((c) => row(c.label, c))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
