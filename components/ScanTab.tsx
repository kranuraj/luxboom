"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { pickChart } from "@/components/ChartPicker";
import { MiniChartGrid, useViewMode, ViewToggle } from "@/components/MiniChartGrid";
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
import { quoteOf } from "@/lib/live-shared";
import { fetchThemes } from "@/lib/themes-query";
import "./admin-screeners.css";

type Scan = { id: number; name: string; note: string; builtin: string | null; last_run: string | null };
type Hit = { symbol: string; exchange: string; info: { close?: number; chg?: number | null; t?: number; depths?: number[]; pivot?: number; dry?: number; weeks?: number; vol?: number; base?: number; high52?: number; rs?: number; st?: boolean; rsi?: number; r70?: boolean; days?: number; volb?: boolean; dist?: number; level?: Level; gap?: number } };
/** Highest volume + gap up: how far back the volume is the highest. */
type Level = "ever" | "year" | "quarter";
const LEVELS: [Level, string][] = [
  ["ever", "Ever"],
  ["year", "Year"],
  ["quarter", "Quarter"],
];
type Filter = "gd" | "breakout" | "stacked" | "r70" | "fno" | "strong";
const FILTERS: [Filter, string][] = [
  ["gd", "GD"],
  ["breakout", "GD Breakout"],
  ["stacked", "Stacked EMAs"],
  ["r70", "70+"],
  ["fno", "FnO"],
  ["strong", "Strong themes"],
];

const daysAgo = (n?: number) => (!n ? "Today" : n === 1 ? "1 day ago" : `${n} days ago`);

/** Admins only: the screeners made in Admin → Settings → Screeners, one chip each, their stocks below. */
export function ScanTab({ demo, isAdmin = false }: { demo: boolean; isAdmin?: boolean }) {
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
  const [signals, setSignals] = useState<{ gd: Set<string>; breakout: Set<string> } | null>(null);
  const [fno, setFno] = useState<Set<string> | null>(null);
  const [strong, setStrong] = useState<Set<string> | null>(null);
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
    if (on.has("strong") && !strong)
      fetchThemes(demo).then(
        (f) => {
          const best = new Map<string, { state: string; score: number }>();
          for (const t of f?.themes ?? [])
            for (const st of t.stocks) {
              const cur = best.get(st.symbol);
              if (!cur || t.score > cur.score) best.set(st.symbol, { state: t.state, score: t.score });
            }
          setStrong(new Set([...best].filter(([, v]) => v.state === "leading" || v.state === "emerging").map(([k]) => k)));
        },
        () => setStrong(new Set()),
      );
  }, [on, demo, signals, fno, strong]);

  useEffect(() => {
    if (demo) return setScans([]);
    const sb = createClient();
    // Admins see every switched-on scan; members only the ones the admin shares (names, never rules).
    const read = isAdmin
      ? sb.from("screeners").select("id,name,note,builtin,last_run").eq("enabled", true).order("position").order("id")
      : sb.rpc("member_scans");
    void read
      .then(({ data, error: e }) => {
        if (e) return setError("Couldn't load the scans. Try again in a moment.");
        const list = (data ?? []) as Scan[];
        setScans(list);
        const saved = readKept<number>("scan.pick");
        setPick(list.find((s) => s.id === saved)?.id ?? list[0]?.id ?? null);
      });
  }, [demo, isAdmin]);

  useEffect(() => {
    if (pick == null) return;
    writeKept("scan.pick", pick);
    setHits(null);
    let live = true;
    void createClient()
      .from("screener_hits")
      .select("symbol,exchange,info")
      .eq("screener_id", pick)
      .limit(500)
      .then(({ data, error: e }) => {
        if (!live) return;
        if (e) return setError("Couldn't load this scan. Try again in a moment.");
        const list = (data ?? []) as Hit[];
        // Highest volume + gap up: today's first. Every scan: the biggest move first.
        list.sort((a, b) => (a.info.level ? (a.info.days ?? 0) - (b.info.days ?? 0) : 0) || (b.info.chg ?? -Infinity) - (a.info.chg ?? -Infinity));
        setHits(list);
      });
    return () => {
      live = false;
    };
  }, [pick]);

  const choices = useMemo(() => (scans ?? []).map((s) => ({ id: s.id, name: s.name, title: isAdmin ? s.note || undefined : undefined })), [scans, isAdmin]);
  const scan = scans?.find((s) => s.id === pick);
  const live = useLiveOver(demo, "NSE", scan?.last_run);
  const quote = (h: Hit) => (h.exchange === "NSE" ? quoteOf(live, h.symbol) : null);
  const chg = (h: Hit) => quote(h)?.[1] ?? h.info.chg;
  const vcp = Boolean(scan?.builtin?.startsWith("vcp"));
  const lead = scan?.builtin === "luxlead";
  const st2 = scan?.builtin === "stage2";
  const vol = scan?.builtin === "volgap";
  const query = q.trim().toUpperCase();
  const shown = useMemo(
    () =>
      hits?.filter((h) => {
        if (query && !h.symbol.includes(query)) return false;
        if (vol && levels.length && !levels.includes(h.info.level!)) return false;
        if (on.has("gd") && !signals?.gd.has(h.symbol)) return false;
        if (on.has("breakout") && !signals?.breakout.has(h.symbol)) return false;
        if (on.has("stacked") && !h.info.st) return false;
        if (on.has("r70") && !h.info.r70) return false;
        if (on.has("fno") && !fno?.has(h.symbol)) return false;
        if (on.has("strong") && !strong?.has(h.symbol)) return false;
        return true;
      }) ?? null,
    [hits, query, on, signals, fno, strong, vol, levels],
  );
  const items = useMemo(() => (shown ?? []).map((h) => ({ exchange: h.exchange, symbol: h.symbol })), [shown]);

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
          <ViewToggle view={view} onChange={setView} />
          {vol &&
            LEVELS.map(([l, label]) => (
              <button key={l} type="button" className="chip" aria-pressed={levels.includes(l)} title={`Highest volume: ${label.toLowerCase()}`} onClick={() => setLevels((cur) => (cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l]))}>
                {label}
              </button>
            ))}
          {FILTERS.map(([f, label]) => (
            <button key={f} type="button" className="chip" aria-pressed={on.has(f)} onClick={() => toggle(f)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="scan-bar">
        <span className="scr-meta">
          {shown && hits ? (shown.length === hits.length ? `${hits.length} stocks` : `${shown.length} of ${hits.length} stocks`) : "Loading…"}
          {scan?.last_run ? ` · updated ${new Date(scan.last_run).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}` : ""}
        </span>
      </div>
      {hits === null && <div className="skeleton-row" />}
      {shown && shown.length > 0 && view === "grid" && <MiniChartGrid key={pick} tf="D" label={`${scan?.name ?? "Scan"} charts`} items={items} />}
      {shown && shown.length > 0 && view !== "grid" && (
        <div className="scr-table-wrap">
          <table className="scr-table">
            <thead>
              <tr>
                <th scope="col">Stock</th>
                <th scope="col" className="num"><LtpHead live={live} label="Close" /></th>
                <th scope="col" className="num">Change</th>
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
              </tr>
            </thead>
            <tbody>
              {shown.map((h) => (
                <tr key={`${h.exchange}:${h.symbol}`}>
                  <td>
                    <Link className="scr-stock" href={`/chart/${h.exchange}/${encodeURIComponent(h.symbol)}`} prefetch={false} onClick={(e) => pickChart(e, h.exchange, h.symbol)}>
                      <StockLogo symbol={h.symbol} size={20} />
                      {h.symbol}
                    </Link>
                    <WatchStar demo={demo} exchange={h.exchange} symbol={h.symbol} />
                  </td>
                  <td className="num">{(quote(h)?.[0] ?? h.info.close)?.toLocaleString("en-IN") ?? "—"}</td>
                  <td className={`num ${(chg(h) ?? 0) > 0 ? "up" : (chg(h) ?? 0) < 0 ? "down" : ""}`}>{chg(h) == null ? "—" : `${chg(h)! > 0 ? "+" : ""}${chg(h)!.toFixed(2)}%`}</td>
                  {vcp && (
                    <>
                      <td>
                        {h.info.weeks}W {h.info.t}T {h.info.depths?.map((d) => `${Math.round(d)}%`).join(" → ")}
                      </td>
                      <td className="num">{h.info.pivot?.toLocaleString("en-IN")}</td>
                    </>
                  )}
                  {lead && (
                    <>
                      <td>{daysAgo(h.info.days)}</td>
                      <td className="num">{h.info.pivot?.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {hits && hits.length === 0 && <p className="admin-hint">No stocks in this scan after the latest scan.</p>}
      {hits && hits.length > 0 && shown?.length === 0 && <p className="admin-hint">No stocks match these filters.</p>}
    </div>
  );
}
