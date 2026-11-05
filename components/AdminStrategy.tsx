"use client";

import { Check, RefreshCw, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { TableLoader } from "@/components/TableLoader";
import { shortDate } from "@/lib/dates";
import { PERF_MARKETS, type PerfFeed, type SetupFeed, type SetupLive, type SetupStats } from "@/lib/performance";
import { samplePerformance } from "@/lib/sample-performance";
import { createClient } from "@/lib/supabase/client";

const signed = (n: number | null | undefined, places = 1) =>
  n == null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(places)}%`;
const tone = (n: number | null | undefined) => (n == null || n === 0 ? "" : n > 0 ? " tone-up" : " tone-down");
const tvUrl = (s: string) => `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(`NSE:${s}`)}`;
const STAGE: Record<SetupLive["stage"], string> = { entry: "Buy signal", bounce: "At the retest", retest: "Waiting for retest" };
const MARKET_LABEL: Record<string, string> = { up: "Uptrend", mixed: "Mixed", down: "Downtrend", all: "Any" };
const monthFmt = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

/** Admin → Strategy: the best-so-far strategy — its rules, today's matching stocks and its track record. */
export function AdminStrategy({ demo }: { demo: boolean }) {
  const [feed, setFeed] = useState<PerfFeed | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [nearMiss, setNearMiss] = useState(false);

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
  const concept = setup?.concept;
  const rsi = setup?.rules.rsi ?? 70;
  const all = setup?.live ?? [];
  const matches = all.filter((x) => x.match);
  // Near misses: the setup is there and only one check fails.
  const misses = all.filter((x) => !x.match && x.checks && Object.values(x.checks).filter((v) => !v).length === 1);
  const shown = nearMiss ? [...matches, ...misses] : matches;
  const s = concept?.cells.all ?? null;

  return (
    <section className="admin-panel perf" aria-labelledby="strategy-title">
      <div className="terms-admin-head">
        <div>
          <h2 id="strategy-title">Strategy: best so far</h2>
          <p className="admin-hint">The best version found in 2 years of data, rebuilt and re-matched after every NSE scan.</p>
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
      ) : !setup || !concept ? (
        !error && <p className="quiet">No readings yet. They appear after the next NSE scan.</p>
      ) : (
        <>
          <ol className="strategy-rules">
            <li>
              <strong>Green Dot</strong> in the <strong>upper half of the deviation channel</strong>, then a green candle closes
              above its high (<strong>GD Breakout</strong>).
            </li>
            <li>
              Within {setup.rules.retestWithin} sessions, the low <strong>touches the 10 or 20 EMA</strong>.
            </li>
            <li>
              <strong>Buy</strong> at the close of the first candle that closes above the retest candle&apos;s high.
            </li>
            <li>
              At the buy: <strong>RSI {rsi}+</strong>, <strong>RS line within {Math.round((1 - setup.rules.rsNear) * 100)}% of its 52-week high</strong>,
              and the <strong>market not in a downtrend</strong>.
            </li>
            <li>
              <strong>Stop:</strong> the Green Dot candle&apos;s low. <strong>Exit:</strong> the first close below the 20 EMA.
            </li>
          </ol>

          {s && (
            <dl className="strategy-stats" aria-label="How it did over 2 years">
              <div>
                <dt>Trades</dt>
                <dd>{s.n.toLocaleString("en-IN")}</dd>
                <span>{s.weeks} weeks</span>
              </div>
              <div>
                <dt>Average at exit</dt>
                <dd className={tone(s.avgExit)}>{signed(s.avgExit, 2)}</dd>
                <span>every setup: {signed(concept.base?.avgExit, 2)}</span>
              </div>
              <div>
                <dt>Reached +10%</dt>
                <dd>{s.hit10}%</dd>
                <span>+20%: {s.hit20}%</span>
              </div>
              <div>
                <dt>Typical max gain</dt>
                <dd>{signed(s.gain)}</dd>
                <span>peak after {s.days} sessions</span>
              </div>
              <div>
                <dt>Big moves</dt>
                <dd>{s.hit30 ?? "—"}%</dd>
                <span>
                  reached +30% · +50%: {s.hit50 ?? "—"}% · +100%: {s.hit100 ?? "—"}%
                </span>
              </div>
              <div>
                <dt>Runner potential</dt>
                <dd>{s.pot50 ?? "—"}%</dd>
                <span>
                  hit +50% within a year · +100%: {s.pot100 ?? "—"}% · best {signed(s.potMax, 0)}
                </span>
              </div>
              <div>
                <dt>Won / stopped</dt>
                <dd>{s.win ?? "—"}%</dd>
                <span>stopped {s.stopped ?? "—"}%</span>
              </div>
            </dl>
          )}

          <div className="perf-track-head">
            <h3 className="perf-sub">
              Today&apos;s matches <span className="strategy-count">{matches.length}</span>
            </h3>
            <button type="button" className="chip" aria-pressed={nearMiss} onClick={() => setNearMiss((v) => !v)} title="Also show setups where one check fails">
              Show near misses
            </button>
          </div>
          <p className="perf-read">
            Market today: <strong>{MARKET_LABEL[setup.market ?? "mixed"]}</strong>
            {setup.market === "down" && ". The strategy waits while the market is in a downtrend."}
          </p>
          {shown.length === 0 ? (
            <p className="quiet">No stock matches all the rules right now.</p>
          ) : (
            <div className="terms-log-scroll">
              <table className="terms-log perf-table setup-live">
                <caption className="sr-only">{shown.length} stocks</caption>
                <thead>
                  <tr>
                    <th scope="col">Stock</th>
                    <th scope="col">Stage</th>
                    <th scope="col">Checks</th>
                    <th scope="col">Theme</th>
                    <th scope="col">Breakout</th>
                    <th scope="col" className="right">Close</th>
                    <th scope="col" className="right" title="Buy price, or the price to close above for the buy">
                      Buy / trigger
                    </th>
                    <th scope="col" className="right" title="Stop: the Green Dot candle's low">
                      Stop
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((x) => (
                    <tr key={`${x.symbol}-${x.breakout}`} className={x.match ? undefined : "few"}>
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
                        <span className="strategy-checks">
                          <CheckMark on={x.checks?.rsi} label={`RSI ${x.rsi ?? "—"}`} />
                          <CheckMark on={x.checks?.rs} label="RS high" />
                          <CheckMark on={x.checks?.market} label="Market" />
                          <CheckMark on={x.checks?.channel} label="Channel" />
                        </span>
                      </td>
                      <td>{x.theme ?? "—"}</td>
                      <td className="nowrap">{shortDate(x.breakout)}</td>
                      <td className="right num">{x.close.toLocaleString("en-IN")}</td>
                      <td className="right num">
                        {x.entry != null ? x.entry.toLocaleString("en-IN") : x.trigger != null ? `> ${x.trigger.toLocaleString("en-IN")}` : "—"}
                      </td>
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

          <h3 className="perf-sub">Track record</h3>
          <div className="terms-log-scroll">
            <table className="terms-log perf-table">
              <caption className="sr-only">The strategy&apos;s record by market and by year</caption>
              <thead>
                <tr>
                  <th scope="col">Trades taken</th>
                  <th scope="col" className="right">Trades</th>
                  <th scope="col" className="right">Avg at exit</th>
                  <th scope="col" className="right">Won</th>
                  <th scope="col" className="right">Max gain</th>
                  <th scope="col" className="right">Reached +10%</th>
                  <th scope="col" className="right">+30%</th>
                  <th scope="col" className="right">+50%</th>
                  <th scope="col" className="right">+100%</th>
                  <th scope="col" className="right" title="Highest point within a year, ending only at the stop: % that reached +50%">
                    Potential +50%
                  </th>
                  <th scope="col" className="right">Stopped</th>
                </tr>
              </thead>
              <tbody>
                <RecordRow label="All" s={concept.cells.all} />
                {PERF_MARKETS.filter(([m]) => m === "up" || m === "mixed").map(([m, label]) => (
                  <RecordRow key={m} label={`Market: ${label}`} s={concept.cells[m]} />
                ))}
                <RecordRow label={`Before ${shortDate(concept.halves.split)}`} s={concept.halves.first} />
                <RecordRow label={`Since ${shortDate(concept.halves.split)}`} s={concept.halves.second} />
                <RecordRow label="Every setup (no checks)" s={concept.base} base />
              </tbody>
            </table>
          </div>

          {(concept.winners?.length ?? 0) > 0 && (
            <>
              <h3 className="perf-sub">Biggest winners</h3>
              <p className="perf-read">
                <em>Under the rule</em>: the highest point before the stop or the first close below the 20 EMA.{" "}
                <em>Potential</em>: the highest point within a year, ending only at the stop. The gap shows what a looser exit
                could have kept.
              </p>
              <div className="terms-log-scroll">
                <table className="terms-log perf-months">
                  <caption className="sr-only">The strategy&apos;s ten biggest runners</caption>
                  <thead>
                    <tr>
                      <th scope="col">Stock</th>
                      <th scope="col">Bought</th>
                      <th scope="col" className="right">Price</th>
                      <th scope="col" className="right">Under the rule</th>
                      <th scope="col" className="right">Potential</th>
                      <th scope="col" className="right">At exit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {concept.winners!.map((w) => (
                      <tr key={`${w.symbol}-${w.day}`}>
                        <th scope="row">
                          <a className="theme-symbol" href={tvUrl(w.symbol)} target="_blank" rel="noopener noreferrer">
                            {w.symbol}
                          </a>
                        </th>
                        <td className="nowrap">{shortDate(w.day)}</td>
                        <td className="right num">{w.entry.toLocaleString("en-IN")}</td>
                        <td className="right num tone-up">{signed(w.gain)}</td>
                        <td className="right num tone-up">{signed(w.potential)}</td>
                        <td className={`right num${tone(w.exit)}`}>{w.open ? "open" : signed(w.exit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {concept.monthly.length > 0 && (
            <>
              <h3 className="perf-sub">By month</h3>
              <div className="terms-log-scroll perf-track">
                <table className="terms-log perf-months">
                  <caption className="sr-only">Trades by the month they were bought</caption>
                  <thead>
                    <tr>
                      <th scope="col">Bought in</th>
                      <th scope="col" className="right">Trades</th>
                      <th scope="col" className="right">Avg at exit</th>
                      <th scope="col" className="right">Won</th>
                      <th scope="col" className="right">Max gain</th>
                      <th scope="col" className="right">Reached +10%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...concept.monthly].reverse().map((m) => (
                      <tr key={m.m} className={m.n < 5 ? "few" : undefined}>
                        <th scope="row">{monthFmt.format(new Date(`${m.m}-01T00:00:00Z`))}</th>
                        <td className="right num">{m.n}</td>
                        <td className={`right num${tone(m.avgExit)}`}>{signed(m.avgExit, 2)}</td>
                        <td className="right num">{m.win == null ? "—" : `${m.win}%`}</td>
                        <td className="right num">{signed(m.gain)}</td>
                        <td className="right num">{m.hit10}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <div className="perf-notes">
            <p>
              <strong>How to read it.</strong> Each trade is bought at the close that confirms the bounce and sold at the stop or
              the first close below the 20 EMA. <em>Avg at exit</em> is the average result of closed trades; <em>Max gain</em> is
              the typical highest point before the exit. Most trades lose a little; the profit comes from the winners, so taking
              every signal matters more than picking favourites.
            </p>
            <p>
              Found by testing 1,159 combinations, then the channel check; each kept because it made money in both halves of the
              record. Channel: where the Green Dot sat in the 128-candle deviation channel as drawn on its own day (today&apos;s
              chart redraws the channel, so old dots can look lower than they were). RS line = price ÷ Nifty 50. Delisted stocks are missing from the history, so results look a little better than reality. Past results
              don&apos;t guarantee future ones; for study, not a recommendation.
            </p>
          </div>
        </>
      )}
    </section>
  );
}

function CheckMark({ on, label }: { on: boolean | undefined; label: string }) {
  return (
    <span className={`strategy-check${on ? " on" : ""}`}>
      {on ? <Check size={12} strokeWidth={2.5} aria-hidden="true" /> : <X size={12} strokeWidth={2.5} aria-hidden="true" />}
      <span>{label}</span>
      <span className="sr-only">{on ? "passes" : "fails"}</span>
    </span>
  );
}

function RecordRow({ label, s, base }: { label: string; s: SetupStats | null; base?: boolean }) {
  return (
    <tr className={base ? "base" : s && s.n < 30 ? "few" : undefined}>
      <th scope="row">{label}</th>
      <td className="right num">{s ? s.n.toLocaleString("en-IN") : "—"}</td>
      <td className={`right num${tone(s?.avgExit)}`}>{signed(s?.avgExit, 2)}</td>
      <td className="right num">{s?.win == null ? "—" : `${s.win}%`}</td>
      <td className="right num">{signed(s?.gain)}</td>
      <td className="right num">{s ? `${s.hit10}%` : "—"}</td>
      <td className="right num">{s?.hit30 == null ? "—" : `${s.hit30}%`}</td>
      <td className="right num">{s?.hit50 == null ? "—" : `${s.hit50}%`}</td>
      <td className="right num">{s?.hit100 == null ? "—" : `${s.hit100}%`}</td>
      <td className="right num">{s?.pot50 == null ? "—" : `${s.pot50}%`}</td>
      <td className="right num">{s?.stopped == null ? "—" : `${s.stopped}%`}</td>
    </tr>
  );
}
