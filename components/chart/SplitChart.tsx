"use client";

import Link from "next/link";
import { ArrowLeft, ArrowLeftRight, Square } from "lucide-react";
import { useEffect, useState } from "react";
import { openSplitChannel, type SplitMsg } from "@/lib/chart/split";
import "./chart.css";

const SIDE_KEY = "lb:split-weekly-side";

/**
 * Split view (desktop): the same stock weekly and daily side by side. Each side is the full chart in a
 * frame of this site; the crosshair, drawings and stock follow from one side to the other.
 */
export function SplitChart({ exchange, symbol: first }: { exchange: string; symbol: string }) {
  const [id, setId] = useState<string | null>(null);
  const [symbol, setSymbol] = useState(first);
  const [weeklyRight, setWeeklyRight] = useState(false);

  useEffect(() => {
    setId(Math.random().toString(36).slice(2, 12));
    try {
      setWeeklyRight(window.localStorage.getItem(SIDE_KEY) === "right");
    } catch {
      // weekly on the left
    }
  }, []);

  // A stock switched on either side: the address and title follow.
  useEffect(() => {
    if (!id) return;
    const ch = openSplitChannel(id);
    if (!ch) return;
    ch.onmessage = (e: MessageEvent<SplitMsg>) => {
      const m = e.data;
      if (m?.t !== "stock") return;
      setSymbol(m.sym);
      window.history.replaceState(null, "", `/chart/${m.ex}/${encodeURIComponent(m.sym)}?split=1`);
      document.title = `${m.sym} · Split · LuxBoom`;
    };
    return () => ch.close();
  }, [id]);

  const swap = () => {
    const next = !weeklyRight;
    setWeeklyRight(next);
    try {
      window.localStorage.setItem(SIDE_KEY, next ? "right" : "left");
    } catch {
      // not remembered
    }
  };
  const src = (tf: "W" | "D") => `/chart/${exchange}/${encodeURIComponent(first)}?tf=${tf}&pane=${id}`;

  return (
    <div className="split-page">
      <header className="split-head">
        <Link href="/" className="ct-back" aria-label="Back to the screener">
          <ArrowLeft size={20} strokeWidth={1.9} aria-hidden="true" />
        </Link>
        <h1 className="split-title">
          {symbol} <span className="ct-ex">{exchange}</span>
        </h1>
        <span className="split-labels" aria-hidden="true">
          {weeklyRight ? "Daily | Weekly" : "Weekly | Daily"}
        </span>
        <button type="button" className="tb-btn tb-icon" onClick={swap} aria-label="Swap sides" data-tip="Swap sides">
          <ArrowLeftRight size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <a className="tb-btn tb-icon" href={`/chart/${exchange}/${encodeURIComponent(symbol)}`} aria-label="One chart" data-tip="One chart">
          <Square size={17} strokeWidth={1.8} aria-hidden="true" />
        </a>
      </header>
      <div className="split-body" data-weekly-right={weeklyRight || undefined}>
        {id && (
          <>
            <iframe className="split-pane split-w" src={src("W")} title={`${first} weekly chart`} />
            <iframe className="split-pane split-d" src={src("D")} title={`${first} daily chart`} />
          </>
        )}
      </div>
    </div>
  );
}
