"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { pickChart } from "@/components/ChartPicker";
import { MiniChartGrid, useViewMode, ViewToggle } from "@/components/MiniChartGrid";
import { StockLogo } from "@/components/StockLogo";
import { createClient } from "@/lib/supabase/client";
import "./admin-screeners.css";

type Scan = { id: number; name: string; note: string; builtin: string | null; last_run: string | null };
type Hit = { symbol: string; exchange: string; info: { close?: number; chg?: number | null; t?: number; depths?: number[]; pivot?: number; dry?: number; weeks?: number; vol?: number; base?: number; high52?: number; rs?: number } };

/** Admins only: the screeners made in Admin → Settings → Screeners, one chip each, their stocks below. */
export function ScanTab({ demo }: { demo: boolean }) {
  const [scans, setScans] = useState<Scan[] | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useViewMode();

  useEffect(() => {
    if (demo) return setScans([]);
    void createClient()
      .from("screeners")
      .select("id,name,note,builtin,last_run")
      .eq("enabled", true)
      .order("position")
      .order("id")
      .then(({ data, error: e }) => {
        if (e) return setError("Couldn't load the scans. Try again in a moment.");
        const list = (data ?? []) as Scan[];
        setScans(list);
        let saved = NaN;
        try {
          saved = Number(sessionStorage.getItem("lb_scan_pick"));
        } catch {}
        setPick(list.find((s) => s.id === saved)?.id ?? list[0]?.id ?? null);
      });
  }, [demo]);

  useEffect(() => {
    if (pick == null) return;
    try {
      sessionStorage.setItem("lb_scan_pick", String(pick));
    } catch {}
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
        list.sort((a, b) => (b.info.chg ?? -Infinity) - (a.info.chg ?? -Infinity));
        setHits(list);
      });
    return () => {
      live = false;
    };
  }, [pick]);

  const scan = scans?.find((s) => s.id === pick);
  const vcp = Boolean(scan?.builtin?.startsWith("vcp"));
  const lead = scan?.builtin === "luxlead";
  const items = useMemo(() => (hits ?? []).map((h) => ({ exchange: h.exchange, symbol: h.symbol })), [hits]);

  if (error) return <p className="notice" role="alert">{error}</p>;
  if (!scans) return <div className="skeleton-row" />;
  if (!scans.length)
    return (
      <p className="admin-hint">
        No scans yet. Make one in <Link href="/admin/screeners">Admin → Settings → Screeners</Link>.
      </p>
    );

  return (
    <div className="scan-tab">
      <div className="scan-chips" role="group" aria-label="Scans">
        {scans.map((s) => (
          <button key={s.id} type="button" className="chip" aria-pressed={s.id === pick} onClick={() => setPick(s.id)} title={s.note || undefined}>
            {s.name}
          </button>
        ))}
      </div>
      <div className="scan-bar">
        <span className="scr-meta">
          {hits ? `${hits.length} stocks` : "Loading…"}
          {scan?.last_run ? ` · updated ${new Date(scan.last_run).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}` : ""}
        </span>
        {hits && hits.length > 0 && <ViewToggle view={view} onChange={setView} />}
      </div>
      {hits === null && <div className="skeleton-row" />}
      {hits && hits.length > 0 && view === "grid" && <MiniChartGrid key={pick} tf="D" label={`${scan?.name ?? "Scan"} charts`} items={items} />}
      {hits && hits.length > 0 && view !== "grid" && (
        <div className="scr-table-wrap">
          <table className="scr-table">
            <thead>
              <tr>
                <th scope="col">Stock</th>
                <th scope="col" className="num">Close</th>
                <th scope="col" className="num">Change</th>
                {vcp && (
                  <>
                    <th scope="col">Contractions</th>
                    <th scope="col" className="num">Pivot</th>
                  </>
                )}
                {lead && (
                  <>
                    <th scope="col" className="num">Pivot</th>
                    <th scope="col" className="num">Base</th>
                    <th scope="col" className="num">Volume</th>
                    <th scope="col" className="num">From 52W high</th>
                    <th scope="col" className="num">RS from high</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {hits.map((h) => (
                <tr key={`${h.exchange}:${h.symbol}`}>
                  <td>
                    <Link className="scr-stock" href={`/chart/${h.exchange}/${encodeURIComponent(h.symbol)}`} prefetch={false} onClick={(e) => pickChart(e, h.exchange, h.symbol)}>
                      <StockLogo symbol={h.symbol} size={20} />
                      {h.symbol}
                    </Link>
                  </td>
                  <td className="num">{h.info.close?.toLocaleString("en-IN") ?? "—"}</td>
                  <td className={`num ${(h.info.chg ?? 0) > 0 ? "up" : (h.info.chg ?? 0) < 0 ? "down" : ""}`}>{h.info.chg == null ? "—" : `${h.info.chg > 0 ? "+" : ""}${h.info.chg.toFixed(2)}%`}</td>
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
                      <td className="num">{h.info.pivot?.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="num">{h.info.base?.toFixed(1)}%</td>
                      <td className="num">{h.info.vol?.toFixed(1)}×</td>
                      <td className="num">{h.info.high52?.toFixed(1)}%</td>
                      <td className="num">{h.info.rs?.toFixed(1)}%</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {hits && hits.length === 0 && <p className="admin-hint">No stocks in this scan after the latest scan.</p>}
    </div>
  );
}
