"use client";

import Link from "next/link";
import { useMemo } from "react";
import { pickChart } from "@/components/ChartPicker";
import { EmaOrder } from "@/components/EmaOrder";
import { DiamondMark } from "@/components/Marks";
import { WatchStar } from "@/components/WatchStar";
import { chartUrl } from "@/lib/chart/url";
import { isDemo } from "@/lib/config";
import { shortDate } from "@/lib/dates";
import { parseOrder } from "@/lib/ema";
import { pct, PERIOD_WORDS, tone } from "@/lib/theme-words";
import { FIT_CHECKS, FIT_MIN, type Theme, type ThemePeriod, type ThemeStock } from "@/lib/themes";

/** The stocks of an opened theme, best over the period first. */
export function ThemeStocks({ theme, period, periodLabel }: { theme: Theme; period: ThemePeriod; periodLabel: string }) {
  const stocks = useMemo(
    () => [...theme.stocks].sort((a, b) => (b.ret[period] ?? -Infinity) - (a.ret[period] ?? -Infinity)),
    [theme.stocks, period],
  );
  const big = useMemo(() => Math.max(0.01, ...stocks.map((s) => Math.abs(s.ret[period] ?? 0))), [stocks, period]);
  if (stocks.length === 0) return <p className="theme-missing">No stock data for this theme yet.</p>;
  return (
    <div className="theme-stocks-scroll">
      {/* Roles by name: on phones the rows are laid out as blocks, which would otherwise stop being a table for screen readers. */}
      <table className="theme-stocks of-theme" role="table">
        <caption className="sr-only">
          {theme.name}: {stocks.length} stocks, by return {PERIOD_WORDS[period]}
        </caption>
        <thead>
          <tr>
            <th scope="col">Stock</th>
            <th scope="col" className="right">
              {periodLabel}
            </th>
            <th scope="col">Fit</th>
            <th scope="col">EMA order</th>
            <th scope="col" className="right">
              RSI
            </th>
            <th scope="col" className="center">
              &gt; 50 EMA
            </th>
            <th scope="col">Signals</th>
          </tr>
        </thead>
        <tbody>
          {stocks.map((s) => (
            <StockRow key={s.symbol} stock={s} period={period} big={big} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StockRow({ stock: s, period, big }: { stock: ThemeStock; period: ThemePeriod; big: number }) {
  const ret = s.ret[period];
  return (
    <tr role="row">
      <td role="cell" className="c-stock">
        <Link className="theme-symbol" href={chartUrl("NSE", s.symbol)} prefetch={false} onClick={(e) => pickChart(e, "NSE", s.symbol)} title={`Open the ${s.symbol} chart`}>
          {s.symbol}
        </Link>
        <WatchStar demo={isDemo} exchange="NSE" symbol={s.symbol} />
        <span className="theme-company">{s.name}</span>
      </td>
      <td role="cell" className={`c-move right num tone-${tone(ret)}`}>
        <span className="theme-stock-move">
          <span className="theme-stock-bar" aria-hidden="true">
            <span className={tone(ret)} style={{ width: `${Math.min(100, (Math.abs(ret ?? 0) / big) * 100)}%` }} />
          </span>
          {pct(ret)}
        </span>
      </td>
      <td role="cell" className="c-fit">
        <StockFit stock={s} />
      </td>
      <td role="cell" className="c-order">
        <EmaOrder order={parseOrder(s.emaOrder)} />
      </td>
      <td role="cell" className={s.rsi != null && s.rsi >= 55 ? "c-rsi right num metric-hot" : "c-rsi right num"}>{s.rsi == null ? "—" : s.rsi.toFixed(1)}</td>
      <td role="cell" className="c-above center">
        {s.above50 ? (
          <span className="theme-tick" title="Above its 50-day EMA">
            ✓<span className="sr-only">Above</span>
          </span>
        ) : (
          <span className="theme-dash" title="Below its 50-day EMA">
            –<span className="sr-only">Below</span>
          </span>
        )}
      </td>
      <td role="cell" className="c-marks">
        <span className="theme-marks">
          {s.dot && (
            <span className="theme-mark" title={`GD on ${shortDate(s.dot)}`}>
              <span className="mark-dot dark" aria-hidden="true" />
              <span className="sr-only">GD on {shortDate(s.dot)}</span>
            </span>
          )}
          {s.breakout && (
            <span className="theme-mark" title={`GD Breakout on ${shortDate(s.breakout)}`}>
              <DiamondMark size={10} />
              <span className="sr-only">GD Breakout on {shortDate(s.breakout)}</span>
            </span>
          )}
          {s.newHigh && <span className="theme-tag">52W high</span>}
          {!s.dot && !s.breakout && !s.newHigh && <span className="theme-dash">–</span>}
        </span>
      </td>
    </tr>
  );
}

/** The four checks for one stock, as small squares that fill when passed. */
export function StockFit({ stock: s }: { stock: ThemeStock }) {
  if (!s.checks) return <span className="theme-dash">–</span>;
  const checks = s.checks;
  const passed = FIT_CHECKS.filter(([k]) => checks[k]).map(([, , hint]) => hint);
  const failed = FIT_CHECKS.filter(([k]) => !checks[k]).map(([, , hint]) => hint);
  const title = [passed.length ? `Passes: ${passed.join("; ")}` : "", failed.length ? `Misses: ${failed.join("; ")}` : ""].filter(Boolean).join(". ");
  return (
    <span className={(s.fit ?? 0) >= FIT_MIN ? "stock-fit is-fit" : "stock-fit"} title={title}>
      {FIT_CHECKS.map(([k, label]) => (
        <span key={k} className={checks[k] ? "stock-fit-box on" : "stock-fit-box"} aria-hidden="true">
          {label}
        </span>
      ))}
      <span className="sr-only">
        {s.fit ?? 0} of 4 checks. {title}
      </span>
    </span>
  );
}

