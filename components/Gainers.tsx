"use client";

import "./today.css"; // the page and card colours
import "./gainers.css";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo } from "react";
import { pickChart } from "@/components/ChartPicker";
import { StockLogo } from "@/components/StockLogo";
import { Change } from "@/components/Today";
import { useThemeTags } from "@/components/useThemeTags";
import { WatchStar } from "@/components/WatchStar";
import { publishList } from "@/lib/chart/list";
import { chartUrl } from "@/lib/chart/url";
import { shortDate } from "@/lib/dates";
import { type Gainer, NEAR_HIGH } from "@/lib/gainers";
import { useKept } from "@/lib/kept";
import { useGainers } from "@/lib/use-gainers";

const money = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const crore = (v: number) => `₹${v >= 100 ? Math.round(v).toLocaleString("en-IN") : v.toFixed(1)} Cr`;
const near = (g: Gainer) => g.high != null && g.high >= NEAR_HIGH;
const ago = (g: Gainer) => (g.high == null ? "—" : g.high > -0.05 ? "At its high" : `${Math.abs(g.high).toFixed(1)}% below`);

/** The day's biggest risers on NSE, up to 50, with what tells a strong one from a one-day jump. */
export function Gainers({ demo, scannedAt, today, showThemes, onBack }: { demo: boolean; scannedAt: string | null; today: string; showThemes: boolean; onBack: () => void }) {
  const got = useGainers(demo, scannedAt);
  const [only, setOnly] = useKept("gainers.near", false);
  const themes = useThemeTags({ demo, on: showThemes, keep: "gainers" });
  const rows = useMemo(() => (got?.rows ?? []).filter((g) => !only || near(g)), [got, only]);
  // The chart's next / previous follow this list when a stock is opened from it.
  useEffect(() => publishList("Top gainers", rows.map((g) => ({ exchange: "NSE", symbol: g.symbol }))), [rows]);
  const time = got?.at && new Date(got.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return (
    <div className="gn">
      {themes.panel}
      <button type="button" className="gn-back" onClick={onBack}>
        <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
        Today
      </button>
      <div className="gn-top">
        <div>
          <h2>{!got || got.day === today ? "Today's gainers" : `Gainers on ${shortDate(got.day)}`}</h2>
          <p>NSE{time ? ` · prices at ${time}` : got ? " · closing prices" : ""}</p>
        </div>
        <div className="segmented" role="group" aria-label="Which gainers">
          <button type="button" aria-pressed={!only} onClick={() => setOnly(false)}>
            All
          </button>
          <button type="button" aria-pressed={only} onClick={() => setOnly(true)} title="Within 5% of their highest price in 52 weeks">
            Near 52-week high
          </button>
        </div>
      </div>
      {got === undefined ? (
        <div className="skeleton-row" />
      ) : got === null ? (
        <p className="gn-none" role="alert">Couldn&apos;t load the gainers just now. Please try again in a few minutes.</p>
      ) : !rows.length ? (
        <p className="gn-none">{only ? "None of the top gainers is near its 52-week high." : "No gainers yet. The first prices come in soon after 9:20 am."}</p>
      ) : (
        <table className="gn-table">
          <thead>
            <tr>
              <th scope="col">Stock</th>
              <th scope="col">Price</th>
              <th scope="col">Change</th>
              <th scope="col" title="Money that changed hands in this stock that day">Traded</th>
              <th scope="col" title="Volume against its usual volume">Volume</th>
              <th scope="col">52-week high</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((g) => (
              <tr key={g.symbol} onClick={(e) => pickChart(e, "NSE", g.symbol)}>
                <td className="gn-stock">
                  <StockLogo symbol={g.symbol} size={36} />
                  <span className="gn-who">
                    <span className="gn-line">
                      <Link className="gn-sym" href={chartUrl("NSE", g.symbol)} prefetch={false} title={g.name} onClick={(e) => pickChart(e, "NSE", g.symbol)}>
                        {g.symbol}
                      </Link>
                      <WatchStar demo={demo} exchange="NSE" symbol={g.symbol} />
                    </span>
                    <span className="gn-sub">
                      {g.limit && <span className="gn-mark" title="It has risen as much as the exchange allows in a day, so there are often no sellers">At limit</span>}
                      {near(g) && <span className="gn-mark gn-near">Near high</span>}
                      <span className="gn-tag">{themes.tag(g.symbol)}</span>
                    </span>
                  </span>
                </td>
                <td>₹{money.format(g.price)}</td>
                <td><Change v={g.change} /></td>
                <td>{g.value == null ? "—" : crore(g.value)}</td>
                <td>{g.rvol == null ? "—" : `${g.rvol.toFixed(1)}x`}</td>
                <td className={near(g) ? "gn-up" : undefined}>{ago(g)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="gn-foot">Stocks under ₹20, SME stocks and thinly traded ones are left out. A big day often cools off, so look at the chart first. For study, not a recommendation.</p>
    </div>
  );
}
