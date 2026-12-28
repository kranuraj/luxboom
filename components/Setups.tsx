"use client";

import "./today.css"; // the page and card colours
import "./gainers.css";
import "./themes.css"; // the Fit squares
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { pickChart } from "@/components/ChartPicker";
import { FlagTag } from "@/components/FlagTag";
import { StockLogo } from "@/components/StockLogo";
import { StockFit } from "@/components/ThemeStocks";
import { Change } from "@/components/Today";
import { WatchStar } from "@/components/WatchStar";
import { publishList } from "@/lib/chart/list";
import { chartUrl } from "@/lib/chart/url";
import { shortDate } from "@/lib/dates";
import { useLivePrices } from "@/lib/live-prices";
import { laterThan, quoteOf } from "@/lib/live-shared";
import { sharedThemes } from "@/lib/theme-tags";
import { setupsOf, type ThemeFeed } from "@/lib/themes";

const money = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Every setup in the strong themes, on its own page: what Today's six cards are the start of. */
export function Setups({ demo, scannedAt, onBack }: { demo: boolean; scannedAt: string | null; onBack: () => void }) {
  const [feed, setFeed] = useState<ThemeFeed | null | undefined>(undefined);
  const live = useLivePrices(demo);
  useEffect(() => {
    let on = true;
    sharedThemes(demo).then(
      (f) => on && setFeed(f),
      () => on && setFeed(null),
    );
    return () => {
      on = false;
    };
  }, [demo]);
  const rows = useMemo(() => setupsOf([...(feed?.themes ?? [])].sort((a, b) => a.rank - b.rank || b.score - a.score)), [feed]);
  // The chart's next / previous follow this list when a stock is opened from it.
  useEffect(() => publishList("Best setups", rows.map(({ stock }) => ({ exchange: "NSE", symbol: stock.symbol }))), [rows]);
  const newer = live && laterThan(live, scannedAt) ? live : null;
  return (
    <div className="gn">
      <button type="button" className="gn-back" onClick={onBack}>
        <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
        Today
      </button>
      <div className="gn-top">
        <div>
          <h2>Best setups in strong themes</h2>
          <p>Fresh GDs, no GD Breakout yet, in Emerging and Leading themes</p>
        </div>
      </div>
      {feed === undefined ? (
        <div className="skeleton-row" />
      ) : feed === null ? (
        <p className="gn-none" role="alert">Couldn&apos;t load the setups just now. Please try again in a few minutes.</p>
      ) : !rows.length ? (
        <p className="gn-none">No fresh GDs in Emerging or Leading themes right now.</p>
      ) : (
        <table className="gn-table">
          <thead>
            <tr>
              <th scope="col">Stock</th>
              <th scope="col">Price</th>
              <th scope="col">Change</th>
              <th scope="col">GD</th>
              <th scope="col" title="How many LuxBoom checks the stock passes">Fit</th>
              <th scope="col">RSI</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ stock: s, theme }) => {
              const now = newer ? quoteOf(newer, s.symbol) : null;
              const price = now?.[0] ?? s.close;
              return (
                <tr key={s.symbol} onClick={(e) => pickChart(e, "NSE", s.symbol)}>
                  <td className="gn-stock">
                    <StockLogo symbol={s.symbol} size={36} />
                    <span className="gn-who">
                      <span className="gn-line">
                        <Link className="gn-sym" href={chartUrl("NSE", s.symbol)} prefetch={false} title={s.name} onClick={(e) => pickChart(e, "NSE", s.symbol)}>
                          {s.symbol}
                        </Link>
                        <WatchStar demo={demo} exchange="NSE" symbol={s.symbol} />
                        <FlagTag exchange="NSE" symbol={s.symbol} />
                      </span>
                      <span className="gn-sub">
                        <span className="gn-mark">{theme.name}</span>
                      </span>
                    </span>
                  </td>
                  <td>{price == null ? "—" : `₹${money.format(price)}`}</td>
                  <td><Change v={now?.[1] ?? s.ret.d} /></td>
                  <td>{s.dot ? shortDate(s.dot) : "—"}</td>
                  <td><StockFit stock={s} /></td>
                  <td>{s.rsi == null ? "—" : s.rsi.toFixed(1)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="gn-foot">Strongest theme first, then the stocks that pass most LuxBoom checks. A fresh GD is one in the last 10 sessions. For study, not a recommendation.</p>
    </div>
  );
}
