"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { pickChart } from "@/components/ChartPicker";
import { StockFit } from "@/components/ThemeStocks";
import { WatchStar } from "@/components/WatchStar";
import { chartUrl } from "@/lib/chart/url";
import { isDemo } from "@/lib/config";
import { shortDate } from "@/lib/dates";
import { pct, tone } from "@/lib/theme-words";
import { STATE_LABEL, type Setup, type Theme, type ThemeStock } from "@/lib/themes";
import { useModalFocus } from "@/lib/use-modal-focus";

/** Keeps the focus inside, the page behind still, and closes on Escape. */
function useDrawer(open: boolean, onClose: () => void) {
  const panel = useRef<HTMLDivElement>(null);
  useModalFocus(open, panel);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  return panel;
}

export function SetupsDrawer({ open, onClose, setups }: { open: boolean; onClose: () => void; setups: Setup[] }) {
  const panel = useDrawer(open, onClose);
  return (
    <div className="drawer" data-open={open} aria-hidden={!open} inert={!open}>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut */}
      <div className="drawer-scrim" onClick={onClose} />
      <div className="drawer-panel timeline-panel" role="dialog" aria-modal="true" aria-labelledby="setups-title" ref={panel}>
        <div className="drawer-head">
          <div>
            <h2 id="setups-title">Setups in strong themes</h2>
            <p className="rotation-sub">Fresh GDs (no GD Breakout yet) inside Emerging and Leading themes</p>
          </div>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {open &&
          (setups.length === 0 ? (
            <p className="rotation-empty">No fresh GDs in Emerging or Leading themes right now.</p>
          ) : (
            <div className="theme-stocks-scroll">
              <table className="theme-stocks setups-table">
                <caption className="sr-only">{setups.length} setups</caption>
                <thead>
                  <tr>
                    <th scope="col">Stock</th>
                    <th scope="col">Theme</th>
                    <th scope="col">GD</th>
                    <th scope="col" className="setup-fit">Fit</th>
                    <th scope="col" className="right">
                      RSI
                    </th>
                    <th scope="col" className="right">
                      1W
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {setups.map(({ stock: s, theme }) => (
                    <tr key={s.symbol}>
                      <td>
                        <Link className="theme-symbol" href={chartUrl("NSE", s.symbol)} prefetch={false} onClick={(e) => pickChart(e, "NSE", s.symbol)} title={`Open the ${s.symbol} chart`}>
                          {s.symbol}
                        </Link>
                        <WatchStar demo={isDemo} exchange="NSE" symbol={s.symbol} />
                        <span className="theme-company setup-company">{s.name}</span>
                      </td>
                      <td>
                        <span className="setup-theme">{theme.name}</span>
                        <span className={`state-pill state-${theme.state}`}>{STATE_LABEL[theme.state]}</span>
                      </td>
                      <td className="nowrap">
                        <span className="mark-dot dark" aria-hidden="true" /> {shortDate(s.dot!)}
                      </td>
                      <td className="setup-fit">
                        <StockFit stock={s} />
                      </td>
                      <td className={s.rsi != null && s.rsi >= 55 ? "right num metric-hot" : "right num"}>{s.rsi == null ? "—" : s.rsi.toFixed(1)}</td>
                      <td className={`right num tone-${tone(s.ret.w)}`}>{pct(s.ret.w)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        <p className="rotation-foot">
          A fresh GD is one in the last 10 sessions. Themes are in rank order; within a theme, stocks passing more LuxBoom
          checks come first. For study, not a recommendation.
        </p>
      </div>
    </div>
  );
}

export type Early = { stock: ThemeStock; theme: Theme; why: string };

const themeWhy = (t: Theme) => (t.badges?.jumper ? "Rank jumper" : t.badges?.accum ? "Accumulating" : t.state === "emerging" ? "Emerging" : null);

/**
 * Early list: before the GD. Stocks in themes that are just turning (rank jumper, quiet accumulation
 * or Emerging) whose RS line is at or near a 52-week high, with a tight range or drying volume, and no
 * GD Breakout yet. RS-line highs first, then theme strength.
 */
export function earlyOf(themes: Theme[]): Early[] {
  const seen = new Set<string>();
  const out: Early[] = [];
  for (const theme of [...themes].sort((a, b) => b.score - a.score)) {
    const why = themeWhy(theme);
    if (!why) continue;
    for (const stock of theme.stocks) {
      const quiet = stock.tight || (stock.volRatio != null && stock.volRatio < 0.8);
      if (!(stock.rsHigh || stock.rsNear) || !quiet || stock.breakout || seen.has(stock.symbol)) continue;
      seen.add(stock.symbol);
      out.push({ stock, theme, why });
    }
  }
  return out.sort((a, b) => Number(!!b.stock.rsHigh) - Number(!!a.stock.rsHigh));
}

export function EarlyDrawer({ open, onClose, early }: { open: boolean; onClose: () => void; early: Early[] }) {
  const panel = useDrawer(open, onClose);
  return (
    <div className="drawer" data-open={open} aria-hidden={!open} inert={!open}>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut */}
      <div className="drawer-scrim" onClick={onClose} />
      <div className="drawer-panel timeline-panel" role="dialog" aria-modal="true" aria-labelledby="early-title" ref={panel}>
        <div className="drawer-head">
          <div>
            <h2 id="early-title">Early list</h2>
            <p className="rotation-sub">Leaders in themes that are just turning, before the breakout</p>
          </div>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {open &&
          (early.length === 0 ? (
            <p className="rotation-empty">Nothing on the early list right now.</p>
          ) : (
            <div className="theme-stocks-scroll">
              <table className="theme-stocks setups-table">
                <caption className="sr-only">{early.length} stocks on the early list</caption>
                <thead>
                  <tr>
                    <th scope="col">Stock</th>
                    <th scope="col">Theme</th>
                    <th scope="col">Why</th>
                    <th scope="col" className="right early-rsi">
                      RSI
                    </th>
                    <th scope="col" className="right">
                      1W
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {early.map(({ stock: s, theme, why }) => (
                    <tr key={s.symbol}>
                      <td>
                        <Link className="theme-symbol" href={chartUrl("NSE", s.symbol)} prefetch={false} onClick={(e) => pickChart(e, "NSE", s.symbol)} title={`Open the ${s.symbol} chart`}>
                          {s.symbol}
                        </Link>
                        <WatchStar demo={isDemo} exchange="NSE" symbol={s.symbol} />
                        <span className="theme-company setup-company">{s.name}</span>
                      </td>
                      <td>
                        <span className="setup-theme">{theme.name}</span>
                        <span className="early-why theme">{why}</span>
                      </td>
                      <td>
                        <span className="early-reasons">
                          <span className="early-why">{s.rsHigh ? "RS new high" : "RS near high"}</span>
                          {s.tight && <span className="early-why">Tight</span>}
                          {s.volRatio != null && s.volRatio < 0.8 && <span className="early-why">Vol dry-up</span>}
                          {s.dot && <span className="early-why dot">GD</span>}
                        </span>
                      </td>
                      <td className={s.rsi != null && s.rsi >= 55 ? "right num metric-hot early-rsi" : "right num early-rsi"}>{s.rsi == null ? "—" : s.rsi.toFixed(1)}</td>
                      <td className={`right num tone-${tone(s.ret.w)}`}>{pct(s.ret.w)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        <p className="rotation-foot">
          Theme: a rank jumper (up 8+ places in 4 weeks from the bottom half), accumulating (more stocks above their 20 EMA
          while the theme still trails Nifty) or Emerging. Stock: RS line at or within 5% of its 52-week high, with a tight
          10-day range or volume under 0.8× its 50-day average, and no GD Breakout yet. For study, not a recommendation.
        </p>
      </div>
    </div>
  );
}
