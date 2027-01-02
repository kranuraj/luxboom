"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { pickChart } from "@/components/ChartPicker";
import { MiniChartGrid, useViewMode, ViewToggle } from "@/components/MiniChartGrid";
import { ActiveFilters, activeFilters, FilterGroup, FilterPanel, FilterRow, FilterToggle } from "@/components/ListTools";
import { ScanPicker } from "@/components/ScanPicker";
import { StockLogo } from "@/components/StockLogo";
import { WatchStar } from "@/components/WatchStar";
import { readKept, useKept, useKeptSearch, writeKept } from "@/lib/kept";
import { createClient } from "@/lib/supabase/client";
import { cache, loadFeed } from "@/lib/client-data";
import { DEFAULT_LOOKBACK_DAYS } from "@/lib/config";
import { loadFno } from "@/lib/fno";
import { LtpHead } from "@/components/LtpHead";
import { useLiveOver } from "@/lib/live-prices";
import { change, price } from "@/lib/figures";
import { quoteOf } from "@/lib/live-shared";
import { inManyScans, inOrder, MANY, type Hit, type Level } from "@/lib/scans";
import { useThemeTags } from "@/components/useThemeTags";
import "./admin-screeners.css";
import { FlagTag } from "@/components/FlagTag";

type Scan = { id: number; name: string; note: string; builtin: string | null; last_run: string | null };
const LEVELS: [Level, string][] = [
  ["ever", "Ever"],
  ["year", "Year"],
  ["quarter", "Quarter"],
];
type Filter = "gd" | "breakout" | "stacked" | "r70" | "fno" | "strong";
const FILTERS: [Filter, string, string][] = [
  ["gd", "GD", "Also on the GD list"],
  ["breakout", "GD Breakout", "Also on the GD Breakout list"],
  ["stacked", "Stacked EMAs", "10 above 20 above 50 above 200"],
  ["r70", "RSI 70+", "Closed above 70 for the first time on the latest day"],
  ["fno", "FnO", "Has futures and options on NSE"],
  ["strong", "Strong themes", "Its strongest theme is Emerging or Leading"],
];

const STATES = { new: "Buy at next open", open: "Still in", stopped: "Stopped out, −8%", below50: "Closed under 50-day", below21: "Closed under 21-day" };
// Gap-up follow-through sells 5% lower, not 8%.
const stateText = (state: keyof typeof STATES, follow: boolean) => (follow && state === "stopped" ? "Stopped out, −5%" : STATES[state]);

// Monthly momentum: what to do, said as an instruction only on the day the month's list is made.
const turnText = (turn: "buy" | "hold" | "sell", fresh?: boolean) =>
  turn === "hold" ? "Hold" : turn === "buy" ? (fresh ? "Buy at next open" : "New this month") : fresh ? "Sell at next open" : "Dropped this month";
const monthDay = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

const daysAgo = (n?: number) => (!n ? "Today" : n === 1 ? "1 day ago" : `${n} days ago`);

/** One scan's stocks, or those in many scans at once. Members read only the scans shared with them (the database's rule). */
async function readHits(demo: boolean, pick: number, scans: Scan[]): Promise<Hit[]> {
  if (demo) {
    const { hits } = (await import("@/lib/sample-scans")).sampleScans();
    return pick === MANY ? inManyScans(hits, scans) : hits.filter((h) => h.screener_id === pick).sort(inOrder);
  }
  const sb = createClient();
  if (pick === MANY) {
    const all: (Hit & { screener_id: number })[] = [];
    // The database hands out 1,000 rows at a time.
    for (let from = 0; from < 10_000; from += 1000) {
      const { data, error } = await sb.from("screener_hits").select("screener_id,symbol,exchange,info").in("screener_id", scans.map((s) => s.id)).order("screener_id").order("exchange").order("symbol").range(from, from + 999);
      if (error) throw error;
      all.push(...((data ?? []) as typeof all));
      if ((data?.length ?? 0) < 1000) break;
    }
    return inManyScans(all, scans);
  }
  const { data, error } = await sb.from("screener_hits").select("symbol,exchange,info").eq("screener_id", pick).limit(500);
  if (error) throw error;
  return ((data ?? []) as Hit[]).sort(inOrder);
}

/** Admins only: the screeners made in Admin → Settings → Screeners, one chip each, their stocks below. */

export function ScanTab({ demo, isAdmin = false, showThemes = false }: { demo: boolean; isAdmin?: boolean; showThemes?: boolean }) {
  const [scans, setScans] = useState<Scan[] | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useViewMode();
  // Filters, like the GD / GD Breakout tabs: kept while switching scans.
  const [q, setQ] = useKeptSearch("scan.query");
  const [onList, setOnList] = useKept<Filter[]>("scan.on", [], { ok: (l) => l.every((x) => FILTERS.some(([f]) => f === x)) });
  const on = useMemo(() => new Set(onList), [onList]);
  const [levels, setLevels] = useKept<Level[]>("scan.levels", [], { ok: (l) => l.every((x) => LEVELS.some(([f]) => f === x)) });
  // "In many scans": at least this many.
  const [least, setLeast] = useKept<number>("scan.least", 2, { ok: (n) => [2, 3, 4].includes(n) });
  const [signals, setSignals] = useState<{ gd: Set<string>; breakout: Set<string> } | null>(null);
  const [fno, setFno] = useState<Set<string> | null>(null);
  // Double bottom only: the rows that did best in the test (a rising market that day, momentum 80 or more).
  const [best, setBest] = useKept<boolean>("scan.best", false, { ok: (b) => typeof b === "boolean" });
  const themes = useThemeTags({ demo, on: showThemes, keep: "scan" });
  const { passes: inThemes, strong: strongTheme, ready: themesReady } = themes;
  const toggle = (f: Filter) =>
    setOnList((cur) => (cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f]));
  // What each filter needs, loaded the first time it's switched on.
  useEffect(() => {
    if ((on.has("gd") || on.has("breakout")) && !signals)
      loadFeed(demo, "NSE", cache.me?.lookbackDays ?? DEFAULT_LOOKBACK_DAYS).then(
        (f) => setSignals({ gd: new Set(f.rows.filter((r) => r.type === "dot").map((r) => r.symbol)), breakout: new Set(f.rows.filter((r) => r.type === "breakout").map((r) => r.symbol)) }),
        () => setSignals({ gd: new Set(), breakout: new Set() }),
      );
    if (on.has("fno") && !fno) loadFno(demo).then(setFno, () => setFno(new Set()));
  }, [on, demo, signals, fno]);

  useEffect(() => {
    const start = (list: Scan[]) => {
      setScans(list);
      const saved = readKept<number>("scan.pick");
      setPick(saved === MANY && list.length > 1 ? MANY : (list.find((s) => s.id === saved)?.id ?? list[0]?.id ?? null));
    };
    if (demo) return void import("@/lib/sample-scans").then((m) => start(m.sampleScans().scans));
    const sb = createClient();
    // Admins see every switched-on scan; members only the ones the admin shares (names, never rules).
    const read = isAdmin
      ? sb.from("screeners").select("id,name,note,builtin,last_run").eq("enabled", true).order("position").order("id")
      : sb.rpc("member_scans");
    void read
      .then(({ data, error: e }) => {
        if (e) return setError("Couldn't load the scans. Try again in a moment.");
        start((data ?? []) as Scan[]);
      });
  }, [demo, isAdmin]);

  useEffect(() => {
    if (pick == null) return;
    writeKept("scan.pick", pick);
    setHits(null);
    let live = true;
    void readHits(demo, pick, scans ?? []).then(
      (list) => live && setHits(list),
      () => live && setError("Couldn't load this scan. Try again in a moment."),
    );
    return () => {
      live = false;
    };
  }, [pick, demo, scans]);

  const choices = useMemo(() => {
    const list: { id: number; name: string; title?: string }[] = (scans ?? []).map((s) => ({ id: s.id, name: s.name, title: isAdmin ? s.note || undefined : undefined }));
    return list.length > 1 ? [{ id: MANY, name: "In many scans", title: "Stocks in two or more of these scans at once" }, ...list] : list;
  }, [scans, isAdmin]);
  const many = pick === MANY;
  // "In many scans" is as fresh as the scan that ran last.
  const scan = many ? { name: "In many scans", builtin: null, last_run: (scans ?? []).map((s) => s.last_run).sort().at(-1) ?? null } : scans?.find((s) => s.id === pick);
  const live = useLiveOver(demo, "NSE", scan?.last_run);
  const quote = (h: Hit) => (h.exchange === "NSE" ? quoteOf(live, h.symbol) : null);
  const chg = (h: Hit) => quote(h)?.[1] ?? h.info.chg;
  const vcp = Boolean(scan?.builtin?.startsWith("vcp"));
  const lead = scan?.builtin === "luxlead";
  const st2 = scan?.builtin === "stage2";
  const vol = scan?.builtin === "volgap";
  const turned = scan?.builtin === "upside" || scan?.builtin === "oops";
  const daily = turned || scan?.builtin === "reclaim";
  const tight = scan?.builtin === "tight3";
  const leaders = scan?.builtin === "tightlead";
  const slim = scan?.builtin === "canslim";
  const double = scan?.builtin === "doublebottom";
  const monthly = scan?.builtin === "momentum20";
  const follow = scan?.builtin === "gapfollow";
  const query = q.trim().toUpperCase();
  const shown = useMemo(
    () =>
      hits?.filter((h) => {
        if (query && !h.symbol.includes(query)) return false;
        if (many && (h.scans?.length ?? 0) < least) return false;
        if (vol && levels.length && !levels.includes(h.info.level!)) return false;
        if (on.has("gd") && !signals?.gd.has(h.symbol)) return false;
        if (on.has("breakout") && !signals?.breakout.has(h.symbol)) return false;
        if (on.has("stacked") && !h.info.st) return false;
        if (on.has("r70") && !h.info.r70) return false;
        if (on.has("fno") && !fno?.has(h.symbol)) return false;
        if (on.has("strong") && themesReady && !strongTheme(h.symbol)) return false;
        if (!inThemes(h.symbol)) return false;
        if (double && best && !(h.info.up && (h.info.mom ?? 0) >= 80)) return false;
        return true;
      }) ?? null,
    [hits, query, on, signals, fno, themesReady, strongTheme, inThemes, vol, levels, many, least, double, best],
  );
  const items = useMemo(() => (shown ?? []).map((h) => ({ exchange: h.exchange, symbol: h.symbol })), [shown]);

  const filters = FILTERS.filter(([f]) => f !== "strong" || themesReady);
  const flipLevel = (l: Level) => setLevels((cur) => (cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l]));
  // The filters in use, beside the Filters button: a tap takes one off.
  const active = activeFilters([
    [many && least > 2, `${least}+ scans`, () => setLeast(2)],
    ...LEVELS.map(([l, label]): [unknown, string, () => void] => [vol && levels.includes(l), `Volume: ${label.toLowerCase()}`, () => flipLevel(l)]),
    ...filters.map(([f, label]): [unknown, string, () => void] => [on.has(f), label, () => toggle(f)]),
    [themes.picked, themes.label, themes.clear],
  ]);
  const clear = () => {
    setLeast(2);
    setLevels([]);
    setOnList([]);
    setBest(false);
    themes.clear();
  };

  if (error) return <p className="notice" role="alert">{error}</p>;
  if (!scans) return <div className="skeleton-row" />;
  if (!scans.length)
    return (
      <p className="admin-hint">
        {isAdmin ? (
          <>
            No scans yet. Make one in <Link href="/admin/screeners">Admin → Settings → Screeners</Link>.
          </>
        ) : (
          "No scans yet."
        )}
      </p>
    );

  return (
    <div className="scan-tab">
      <ScanPicker label="Scans" items={choices} value={pick} onPick={setPick} />
      {/* The same search and filter row as the other tabs (on phones the top bar's search button opens it). */}
      <div className="filters scan-filters">
        <label className="search">
          <span className="sr-only">Search stocks in this scan</span>
          <Search size={17} strokeWidth={1.75} aria-hidden="true" />
          <input
            type="search"
            inputMode="search"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="Search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <div className="chips" role="group" aria-label="Filters">
          <FilterPanel active={active} found={shown?.length} onClear={clear}>
            {many && (
              <FilterGroup title="In how many scans">
                <FilterRow>
                  {[3, 4].map((n) => (
                    <button key={n} type="button" className="chip" aria-pressed={least === n} title={`In ${n} or more scans`} onClick={() => setLeast(least === n ? 2 : n)}>
                      {n}+ scans
                    </button>
                  ))}
                </FilterRow>
              </FilterGroup>
            )}
            {vol && (
              <FilterGroup title="Highest volume">
                <FilterRow>
                  {LEVELS.map(([l, label]) => (
                    <button key={l} type="button" className="chip" aria-pressed={levels.includes(l)} title={`Highest volume: ${label.toLowerCase()}`} onClick={() => flipLevel(l)}>
                      {label}
                    </button>
                  ))}
                </FilterRow>
              </FilterGroup>
            )}
            <FilterGroup title="Show only">
              {filters.map(([f, label, hint]) => (
                <FilterToggle key={f} label={label} hint={hint} on={on.has(f)} onChange={() => toggle(f)} />
              ))}
            </FilterGroup>
            {themesReady && (
              <FilterGroup title="Narrow by">
                <FilterRow>{themes.filter()}</FilterRow>
              </FilterGroup>
            )}
          </FilterPanel>
          <ViewToggle view={view} onChange={setView} />
          <ActiveFilters active={active} />
        </div>
      </div>
      {themes.panel}
      <div className="scan-bar">
        <span className="scr-meta">
          {shown && hits ? (shown.length === hits.length ? `${hits.length} stocks` : `${shown.length} of ${hits.length} stocks`) : "Loading…"}
          {scan?.last_run ? ` · updated ${new Date(scan.last_run).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}` : ""}
        </span>
      </div>
      {double && (
        <>
          <div className="chips">
            <button type="button" className="chip" aria-pressed={best} onClick={() => setBest(!best)}>
              Best setups
            </button>
          </div>
          <p className="admin-hint">
            On trial. Best setups are breakouts in a rising market with momentum 80 or more. Only those marked “Today” are new; older ones show how they went.
          </p>
        </>
      )}
      {follow && (
        <p className="admin-hint">
          On trial. A big gap-up, a short rest, then a new breakout. Only those marked “Today” are new; older ones show how they went. In past tests only 3 in 10 made money, with a few big winners.
        </p>
      )}
      {monthly && (
        <p className="admin-hint">
          On trial. The 20 strongest stocks, changed only at each month’s end: buy equal amounts, hold those marked Hold, sell those marked Sell. In past tests it once fell 40%.
        </p>
      )}
      {hits === null && <div className="skeleton-row" />}
      {shown && shown.length > 0 && view === "grid" && <MiniChartGrid key={pick} tf="D" label={`${scan?.name ?? "Scan"} charts`} items={items} />}
      {shown && shown.length > 0 && view !== "grid" && (
        <div key={pick} className="scr-table-wrap" onScroll={(e) => e.currentTarget.toggleAttribute("data-moved", e.currentTarget.scrollLeft > 2)}>
          <table className="scr-table">
            <thead>
              <tr>
                <th scope="col">Stock</th>
                {many && <th scope="col" className="num">Scans</th>}
                <th scope="col" className="num"><LtpHead live={live} label="Close" /></th>
                <th scope="col" className="num">Change</th>
                {many && <th scope="col">Found in</th>}
                {vcp && (
                  <>
                    <th scope="col">Contractions</th>
                    <th scope="col" className="num">Pivot</th>
                  </>
                )}
                {lead && (
                  <>
                    <th scope="col">Breakout</th>
                    <th scope="col" className="num">Pivot</th>
                    <th scope="col" className="num">Base</th>
                    <th scope="col" className="num">Volume</th>
                    <th scope="col" className="num">From 52W high</th>
                    <th scope="col" className="num">RS from high</th>
                  </>
                )}
                {st2 && (
                  <>
                    <th scope="col" className="num">Weeks in Stage 2</th>
                    <th scope="col">Breakout volume</th>
                    <th scope="col" className="num">RS vs index</th>
                    <th scope="col" className="num">Above 30W average</th>
                  </>
                )}
                {vol && (
                  <>
                    <th scope="col">Day</th>
                    <th scope="col">Highest volume</th>
                    <th scope="col" className="num">Gap up</th>
                    <th scope="col" className="num">Volume vs average</th>
                  </>
                )}
                {daily && (
                  <>
                    <th scope="col">Day</th>
                    {turned && <th scope="col" className="num" title="How far it went under the day before's low">Under previous low</th>}
                    <th scope="col" className="num" title="100% is the day's high, 0% its low">Close in day&apos;s range</th>
                    <th scope="col" className="num">Volume vs average</th>
                  </>
                )}
                {leaders && (
                  <>
                    <th scope="col" className="num" title="The average daily high-to-low move of the last 5 sessions">Daily swing now</th>
                    <th scope="col" className="num" title="The same average over the last 50 sessions">Usual swing</th>
                    <th scope="col" className="num" title="Now against usual: the smaller, the tighter">Of usual</th>
                    <th scope="col" className="num">From 52W high</th>
                  </>
                )}
                {slim && (
                  <>
                    <th scope="col" className="num" title="Latest quarter's profit against the same quarter a year before">Quarter profit</th>
                    <th scope="col" className="num" title="Yearly profit growth a year, over the last 3 years">3-year growth</th>
                    <th scope="col" className="num" title="Strength over the last year, 99 is the strongest">Strength</th>
                    <th scope="col" className="num">From 52W high</th>
                  </>
                )}
                {double && (
                  <>
                    <th scope="col" title="Sessions since it broke out">Broke out</th>
                    <th scope="col" title="The market that day. Only breakouts in a rising market passed the test">Market</th>
                    <th scope="col" className="num" title="The middle of the W">Buy point</th>
                    <th scope="col" className="num" title="Strength over the last year on the day, 99 is the strongest">Strength</th>
                    <th scope="col" className="num" title="The six-month rise against how jumpy the price was, 99 is the most. 80 or more did better in the test">Momentum</th>
                    <th scope="col" className="num" title="Bought at the next open">Result since</th>
                    <th scope="col" title="Sold 8% lower, or after a close under the 50-day average">Now</th>
                  </>
                )}
                {follow && (
                  <>
                    <th scope="col" title="Sessions since it broke out">Broke out</th>
                    <th scope="col" className="num" title="How far above the day before’s close it opened">Gap up</th>
                    <th scope="col" className="num" title="Sessions from the gap-up to the breakout">Waited</th>
                    <th scope="col" className="num" title="The breakout day’s volume against its 50-day average">Volume vs average</th>
                    <th scope="col" className="num" title="Bought at the next open">Result since</th>
                    <th scope="col" title="Sold 5% lower, or on a close under the 21-day average">Now</th>
                  </>
                )}
                {monthly && (
                  <>
                    <th scope="col">Do</th>
                    <th scope="col" className="num" title="Momentum place at the last month end, 1 is the strongest">Place</th>
                    <th scope="col" title="The month end it came onto the list">Picked</th>
                    <th scope="col" className="num" title="Bought at the next open">Result since</th>
                  </>
                )}
                {tight && (
                  <>
                    <th scope="col" className="num" title="The highest price of the three tight weeks">3-week high</th>
                    <th scope="col" className="num">To the high</th>
                    <th scope="col" className="num" title="Between the highest and the lowest of the three weekly closes">Closes within</th>
                    <th scope="col" className="num" title="From the low of the 12 weeks before">Rise before</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {shown.map((h) => (
                <tr key={`${h.exchange}:${h.symbol}`} className="scr-row" onClick={(e) => pickChart(e, h.exchange, h.symbol)}>
                  <td>
                    <Link className="scr-stock" href={`/chart/${h.exchange}/${encodeURIComponent(h.symbol)}`} prefetch={false} onClick={(e) => pickChart(e, h.exchange, h.symbol)}>
                      <StockLogo symbol={h.symbol} size={20} />
                      {h.symbol}
                    </Link>
                    <WatchStar demo={demo} exchange={h.exchange} symbol={h.symbol} />
                    <FlagTag exchange={h.exchange} symbol={h.symbol} />
                    {h.exchange === "NSE" && themes.tag(h.symbol)}
                  </td>
                  {many && <td className="num">{h.scans?.length}</td>}
                  <td className="num">{price(quote(h)?.[0] ?? h.info.close)}</td>
                  <td className={`num ${(chg(h) ?? 0) > 0 ? "up" : (chg(h) ?? 0) < 0 ? "down" : ""}`}>{change(chg(h))}</td>
                  {many && (
                    <td>
                      <span className="scan-in">
                        {h.scans?.map((s) => (
                          <button key={s.id} type="button" title={`Open ${s.name}`} onClick={(e) => { e.stopPropagation(); setPick(s.id); }}>
                            {s.name}
                          </button>
                        ))}
                      </span>
                    </td>
                  )}
                  {vcp && (
                    <>
                      <td>
                        {h.info.weeks}W {h.info.t}T {h.info.depths?.map((d) => `${Math.round(d)}%`).join(" → ")}
                      </td>
                      <td className="num">{price(h.info.pivot)}</td>
                    </>
                  )}
                  {lead && (
                    <>
                      <td>{daysAgo(h.info.days)}</td>
                      <td className="num">{price(h.info.pivot)}</td>
                      <td className="num">{h.info.base?.toFixed(1)}%</td>
                      <td className="num">{h.info.vol?.toFixed(1)}×</td>
                      <td className="num">{h.info.high52?.toFixed(1)}%</td>
                      <td className="num">{h.info.rs?.toFixed(1)}%</td>
                    </>
                  )}
                  {st2 && (
                    <>
                      <td className="num">{h.info.weeks}</td>
                      <td>{h.info.volb ? "Heavy (2×+)" : "Light"}</td>
                      <td className="num">{h.info.rs?.toFixed(1)}</td>
                      <td className="num">{h.info.dist?.toFixed(1)}%</td>
                    </>
                  )}
                  {vol && (
                    <>
                      <td>{daysAgo(h.info.days)}</td>
                      <td>{LEVELS.find(([l]) => l === h.info.level)?.[1] ?? "—"}</td>
                      <td className="num">{h.info.gap == null ? "—" : `${h.info.gap.toFixed(1)}%`}</td>
                      <td className="num">{h.info.vol == null ? "—" : `${h.info.vol.toFixed(1)}×`}</td>
                    </>
                  )}
                  {daily && (
                    <>
                      <td>{daysAgo(h.info.days)}</td>
                      {turned && <td className="num">{h.info.under == null ? "—" : `${Math.abs(h.info.under).toFixed(1)}%`}</td>}
                      <td className="num">{h.info.range == null ? "—" : `${h.info.range}%`}</td>
                      <td className="num">{h.info.vol == null ? "—" : `${h.info.vol.toFixed(1)}×`}</td>
                    </>
                  )}
                  {leaders && (
                    <>
                      <td className="num">{h.info.now == null ? "—" : `${h.info.now.toFixed(1)}%`}</td>
                      <td className="num">{h.info.usual == null ? "—" : `${h.info.usual.toFixed(1)}%`}</td>
                      <td className="num">{h.info.width == null ? "—" : `${h.info.width}%`}</td>
                      <td className="num">{h.info.high52 == null ? "—" : h.info.high52 >= 0 ? "At high" : `−${Math.abs(h.info.high52).toFixed(1)}%`}</td>
                    </>
                  )}
                  {slim && (
                    <>
                      <td className="num">{h.info.qg == null ? "—" : `+${h.info.qg}%`}</td>
                      <td className="num">{h.info.yg == null ? "—" : `+${h.info.yg}%`}</td>
                      <td className="num">{h.info.rank ?? "—"}</td>
                      <td className="num">{h.info.high52 == null ? "—" : h.info.high52 >= 0 ? "At high" : `−${Math.abs(h.info.high52).toFixed(1)}%`}</td>
                    </>
                  )}
                  {double && (
                    <>
                      <td>{daysAgo(h.info.days)}</td>
                      <td>{h.info.up ? "Rising" : "Falling"}</td>
                      <td className="num">{price(h.info.pivot)}</td>
                      <td className="num">{h.info.rank ?? "—"}</td>
                      <td className="num">{h.info.mom == null ? "—" : h.info.mom >= 80 ? `High ${h.info.mom}` : h.info.mom}</td>
                      <td className={`num ${(h.info.since ?? 0) > 0 ? "up" : (h.info.since ?? 0) < 0 ? "down" : ""}`}>{h.info.since == null ? "—" : change(h.info.since)}</td>
                      <td>{h.info.state ? stateText(h.info.state, false) : "—"}</td>
                    </>
                  )}
                  {follow && (
                    <>
                      <td>{daysAgo(h.info.days)}</td>
                      <td className="num">{h.info.gap == null ? "—" : `${h.info.gap.toFixed(1)}%`}</td>
                      <td className="num">{h.info.wait == null ? "—" : `${h.info.wait} days`}</td>
                      <td className="num">{h.info.vol == null ? "—" : `${h.info.vol.toFixed(1)}×`}</td>
                      <td className={`num ${(h.info.since ?? 0) > 0 ? "up" : (h.info.since ?? 0) < 0 ? "down" : ""}`}>{h.info.since == null ? "—" : change(h.info.since)}</td>
                      <td>{h.info.state ? stateText(h.info.state, true) : "—"}</td>
                    </>
                  )}
                  {monthly && (
                    <>
                      <td>{h.info.turn ? turnText(h.info.turn, h.info.fresh) : "—"}</td>
                      <td className="num">{h.info.place ?? "—"}</td>
                      <td>{h.info.picked ? monthDay(h.info.picked) : "—"}</td>
                      <td className={`num ${(h.info.gain ?? 0) > 0 ? "up" : (h.info.gain ?? 0) < 0 ? "down" : ""}`}>{h.info.gain == null ? "—" : change(h.info.gain)}</td>
                    </>
                  )}
                  {tight && (
                    <>
                      <td className="num">{price(h.info.pivot)}</td>
                      <td className="num">{h.info.to == null ? "—" : h.info.to <= 0 ? "Above it" : `${h.info.to.toFixed(1)}%`}</td>
                      <td className="num">{h.info.tight == null ? "—" : `${h.info.tight.toFixed(1)}%`}</td>
                      <td className="num">{h.info.rise == null ? "—" : `+${h.info.rise}%`}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {hits && hits.length === 0 && <p className="admin-hint">{many ? "No stock is in two or more scans after the latest scan." : slim ? "No stocks after the latest scan. CAN SLIM names none while the market is below its 50-day average." : "No stocks in this scan after the latest scan."}</p>}
      {hits && hits.length > 0 && shown?.length === 0 && (
        <p className="admin-hint">{double && best ? "No best setups in the last 60 sessions with these filters." : "No stocks match these filters."}</p>
      )}
    </div>
  );
}
