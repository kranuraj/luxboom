"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { pickChart } from "@/components/ChartPicker";
import { StockLogo } from "@/components/StockLogo";
import { WatchStar } from "@/components/WatchStar";
import { publishList, type ChartListItem } from "@/lib/chart/list";
import { chartUrl } from "@/lib/chart/url";
import { shortDate } from "@/lib/dates";
import { useKept } from "@/lib/kept";
import { sharedThemes } from "@/lib/theme-tags";
import { STATE_HINT, STATE_LABEL, THEME_PERIODS, type ThemeFeed, type ThemePeriod } from "@/lib/themes";
import { useModalFocus } from "@/lib/use-modal-focus";
import "./theme-tags.css";

type Props = {
  demo: boolean;
  themeId: number;
  /** The stock it was opened from: marked in the list, its other themes one tap away. */
  symbol?: string;
  onTheme: (id: number) => void;
  onClose: () => void;
  /** On the chart: shows the stock in place instead of following the link. */
  onPick?: (item: ChartListItem, listName: string, items: ChartListItem[]) => void;
};

const pct = (n: number | null | undefined) => (n == null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(2)}%`);

/** Every stock in one theme, over whatever page it was opened from; Back returns there. */
export function ThemePanel({ demo, themeId, symbol, onTheme, onClose, onPick }: Props) {
  const [feed, setFeed] = useState<ThemeFeed | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [period, setPeriod] = useKept<ThemePeriod>("theme.panel.period", "m", { ok: (p) => THEME_PERIODS.some(([x]) => x === p) });
  const [shown, setShown] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const leave = useRef(onClose);
  leave.current = onClose;

  useEffect(() => {
    let live = true;
    sharedThemes(demo).then(
      (f) => live && setFeed(f),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [demo]);

  useModalFocus(true, panel);
  useEffect(() => {
    // Drawn closed first, so it slides in.
    const raf = requestAnimationFrame(() => setShown(true));
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Only this panel: the chart has its own Escape.
      e.stopPropagation();
      leave.current();
    };
    document.addEventListener("keydown", onKey, true);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = before;
    };
  }, []);

  const theme = feed?.themes.find((t) => t.id === themeId);
  const homes = useMemo(() => (symbol ? (feed?.themes ?? []).filter((t) => t.stocks.some((s) => s.symbol === symbol)).sort((a, b) => a.rank - b.rank) : []), [feed, symbol]);
  const stocks = useMemo(() => [...(theme?.stocks ?? [])].sort((a, b) => (b.ret[period] ?? -Infinity) - (a.ret[period] ?? -Infinity)), [theme, period]);
  const items = stocks.map((s) => ({ exchange: "NSE", symbol: s.symbol }));

  return createPortal(
    <div className="drawer theme-panel" data-open={shown}>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut */}
      <div className="drawer-scrim" onClick={onClose} />
      <div className="drawer-panel" role="dialog" aria-modal="true" aria-label={theme ? `${theme.name} stocks` : "Theme stocks"} ref={panel} tabIndex={-1}>
        <button type="button" className="tp-back" onClick={onClose}>
          <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
          Back
        </button>
        {failed ? (
          <p className="notice" role="alert">Couldn&apos;t load this theme. Check your connection and try again.</p>
        ) : feed === undefined ? (
          <div className="skeleton-row" role="status" aria-label="Loading the theme" />
        ) : !theme ? (
          <p className="notice">This theme isn&apos;t there any more.</p>
        ) : (
          <>
            <h2>{theme.name}</h2>
            <p className="tp-meta">
              <span className={`stock-theme-tag state-${theme.state}`} title={STATE_HINT[theme.state]}>{STATE_LABEL[theme.state]}</span>
              <span>Rank {theme.rank} of {feed!.themes.length}</span>
              <span>{stocks.length} {stocks.length === 1 ? "stock" : "stocks"}</span>
              <span>{shortDate(feed!.asOf)}</span>
            </p>
            {homes.length > 1 && (
              <div className="tp-homes" role="group" aria-label={`${symbol}'s themes`}>
                <span>{symbol} is in</span>
                {homes.map((t) => (
                  <button key={t.id} type="button" className="chip" aria-pressed={t.id === themeId} onClick={() => onTheme(t.id)}>
                    {t.name}
                  </button>
                ))}
              </div>
            )}
            <div className="chips tp-periods" role="group" aria-label="Return over">
              {THEME_PERIODS.map(([p, label]) => (
                <button key={p} type="button" className="chip" aria-pressed={period === p} onClick={() => setPeriod(p)}>
                  {label}
                </button>
              ))}
            </div>
            <ul className="tp-stocks" aria-label={`Stocks in ${theme.name}`}>
              {stocks.map((s) => (
                <li key={s.symbol} data-here={s.symbol === symbol || undefined}>
                  <Link
                    href={chartUrl("NSE", s.symbol)}
                    prefetch={false}
                    onClick={(e) => {
                      if (onPick) {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                        e.preventDefault();
                        return onPick({ exchange: "NSE", symbol: s.symbol }, theme.name, items);
                      }
                      // The chart's next / previous then go through this theme.
                      publishList(theme.name, items);
                      pickChart(e, "NSE", s.symbol);
                    }}
                  >
                    <StockLogo symbol={s.symbol} size={26} />
                    <span className="tp-name">
                      <strong>{s.symbol}</strong>
                      <span>{s.name}</span>
                    </span>
                    <span className="tp-nums">
                      <span>{s.close == null ? "—" : `₹${s.close.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</span>
                      <span className={(s.ret[period] ?? 0) > 0 ? "up" : (s.ret[period] ?? 0) < 0 ? "down" : ""}>{pct(s.ret[period])}</span>
                    </span>
                  </Link>
                  <WatchStar demo={demo} exchange="NSE" symbol={s.symbol} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
