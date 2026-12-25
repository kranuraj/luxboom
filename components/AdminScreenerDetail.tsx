"use client";

import Link from "next/link";
import { ArrowLeft, Info } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ScreenerRow } from "@/components/AdminScreeners";
import { setScreenerMembers } from "@/app/admin/screeners/actions";
import { SiteFooter } from "@/components/SiteFooter";
import { StockLogo } from "@/components/StockLogo";
import { MiniChartGrid, useViewMode, ViewToggle } from "@/components/MiniChartGrid";
import { pickChart } from "@/components/ChartPicker";
import { PagePhoneNav } from "@/components/PagePhoneNav";
import { TopBar } from "@/components/TopBar";
import { loadMe, readMeSnapshot, type Me } from "@/lib/client-data";
import { createClient } from "@/lib/supabase/client";
import "./admin-screeners.css";

type Hit = { symbol: string; exchange: string; day: string; info: { close?: number; chg?: number | null; t?: number; depths?: number[]; pivot?: number; dry?: number; weeks?: number; vol?: number } };
type Sort = "symbol" | "chg" | "close";

/** One screener's stocks from the latest scan (admins only). */
export function AdminScreenerDetail({ demo, id, lines }: { demo: boolean; id: number; lines: string[] }) {
  const [me, setMe] = useState<Me | null>(null);
  const [s, setS] = useState<ScreenerRow | null>(null);
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>("chg");
  const [view, setView] = useViewMode();

  useEffect(() => {
    void loadMe(demo).then(setMe).catch(() => undefined);
    if (demo) return setHits([]);
    const sb = createClient();
    void Promise.all([
      sb.from("screeners").select("*").eq("id", id).maybeSingle(),
      sb.from("screener_hits").select("symbol,exchange,day,info").eq("screener_id", id).limit(500),
    ]).then(([a, b]) => {
      if (a.error || b.error) return setError("Couldn't load this screener. Try again in a moment.");
      if (!a.data) return setError("No such screener.");
      setS(a.data as ScreenerRow);
      setHits(b.data as Hit[]);
    });
  }, [demo, id]);

  const sorted = useMemo(() => {
    const list = [...(hits ?? [])];
    if (sort === "symbol") list.sort((a, b) => a.symbol.localeCompare(b.symbol));
    else list.sort((a, b) => (b.info[sort] ?? -Infinity) - (a.info[sort] ?? -Infinity));
    return list;
  }, [hits, sort]);
  const vcp = Boolean(s?.builtin?.startsWith("vcp"));
  const snap = readMeSnapshot();
  const th = (key: Sort, label: string, num = false) => (
    <th scope="col" className={num ? "num" : undefined} aria-sort={sort === key ? (key === "symbol" ? "ascending" : "descending") : undefined}>
      <button type="button" className="scr-sort" onClick={() => setSort(key)}>
        {label}
      </button>
    </th>
  );

  return (
    <>
      <TopBar isAdmin viewer={me?.viewer ?? snap?.viewer ?? null} demo={demo} />
      <main className="wrap admin scr-page">
        <Link href="/admin/screeners" className="back-link">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          Screeners
        </Link>
        <h1>{s?.name ?? "Screener"}</h1>
        {s?.note && <p className="admin-hint">{s.note}</p>}
        {error && (
          <p className="notice" role="alert">
            <Info size={15} strokeWidth={1.75} aria-hidden="true" />
            {error}
          </p>
        )}
        {lines.length > 0 && (
          <details className="scr-preview scr-rules">
            <summary>Criteria ({lines.length})</summary>
            <ul>
              {lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </details>
        )}
        {s && (
          <p className="scr-meta">
            {hits?.length ?? 0} stocks · {s.exchange} · {s.last_run ? `updated ${new Date(s.last_run).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}` : "runs after the next scan"}
            {s.last_error ? " · last run failed" : ""}
          </p>
        )}
        {s && s.members !== undefined && (
          <label className="scr-members">
            <input
              type="checkbox"
              checked={Boolean(s.members)}
              onChange={(e) => {
                const on = e.target.checked;
                setS({ ...s, members: on });
                void setScreenerMembers(s.id, on).then((r) => {
                  if (!r.ok) {
                    setS({ ...s, members: !on });
                    setError(r.message);
                  }
                });
              }}
            />{" "}
            Members see this scan in their Scans list (its name and stocks only)
          </label>
        )}
        {hits && hits.length > 0 && <ViewToggle view={view} onChange={setView} />}
        {hits && hits.length > 0 && view === "grid" && (
          <MiniChartGrid tf="D" label={`${s?.name ?? "Screener"} charts`} items={sorted.map((h) => ({ exchange: h.exchange, symbol: h.symbol }))} />
        )}
        {hits === null && !error && <div className="skeleton-row" />}
        {hits && hits.length > 0 && view !== "grid" && (
          <div className="scr-table-wrap">
            <table className="scr-table">
              <thead>
                <tr>
                  {th("symbol", "Stock")}
                  {th("close", "Close", true)}
                  {th("chg", "Change", true)}
                  {vcp && (
                    <>
                      <th scope="col">Contractions</th>
                      <th scope="col" className="num">Pivot</th>
                      <th scope="col" className="num">Volume dry-up</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {sorted.map((h) => (
                  <tr key={`${h.exchange}:${h.symbol}`}>
                    <td>
                      <Link className="scr-stock" href={`/chart/${h.exchange}/${encodeURIComponent(h.symbol)}`} onClick={(e) => pickChart(e, h.exchange, h.symbol)}>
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
                          {h.info.vol ? ` · BO ${h.info.vol}×V` : ""}
                        </td>
                        <td className="num">{h.info.pivot?.toLocaleString("en-IN")}</td>
                        <td className="num">{h.info.dry != null ? `${Math.round(h.info.dry * 100)}%` : "—"}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {hits && hits.length === 0 && !error && <p className="admin-hint">No stocks match right now.</p>}
        <SiteFooter />
      </main>
      <PagePhoneNav all />
    </>
  );
}
