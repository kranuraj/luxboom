"use client";

import "./today.css"; // the page and card colours
import "./gainers.css"; // the same table
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo } from "react";
import { pickChart } from "@/components/ChartPicker";
import { MiniChartGrid, useViewMode, ViewToggle } from "@/components/MiniChartGrid";
import { StockLogo } from "@/components/StockLogo";
import { Change } from "@/components/Today";
import { WatchStar } from "@/components/WatchStar";
import { publishList } from "@/lib/chart/list";
import { chartUrl } from "@/lib/chart/url";
import { shortDate } from "@/lib/dates";
import { useKept } from "@/lib/kept";
import { doingWell, useListed } from "@/lib/listed";

const money = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Every stock listed within a year, with its listing day, as a list or small charts. */
export function RecentlyListed({ demo, onBack }: { demo: boolean; onBack: () => void }) {
  const got = useListed(demo);
  const [all, setAll] = useKept("listed.all", false);
  const [view, setView] = useViewMode();
  const rows = useMemo(() => (all ? (got ?? []) : doingWell(got ?? [])), [got, all]);
  const items = useMemo(() => rows.map((l) => ({ exchange: "NSE", symbol: l.symbol })), [rows]);
  // The chart's next / previous follow this list when a stock is opened from it.
  useEffect(() => publishList("Recently listed", items), [items]);
  return (
    <div className="gn">
      <button type="button" className="gn-back" onClick={onBack}>
        <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
        Today
      </button>
      <div className="gn-top">
        <div>
          <h2>Recently listed</h2>
          <p>NSE · listed in the last year{got ? ` · ${rows.length} stocks` : ""}</p>
        </div>
        <div className="gn-tools">
          <div className="segmented" role="group" aria-label="Which stocks">
            <button type="button" aria-pressed={!all} onClick={() => setAll(false)} title="Above the 10 and 20 day averages, within 10% of their high">
              Doing well
            </button>
            <button type="button" aria-pressed={all} onClick={() => setAll(true)}>
              All
            </button>
          </div>
          <ViewToggle view={view} onChange={setView} />
        </div>
      </div>
      {got === undefined ? (
        <div className="skeleton-row" />
      ) : got === null ? (
        <p className="gn-none" role="alert">The list isn&apos;t ready just now. It is filled by the next market update.</p>
      ) : !rows.length ? (
        <p className="gn-none">{all ? "No new listings." : "None of the new listings is doing well just now. Tap All to see every one."}</p>
      ) : view === "grid" ? (
        <MiniChartGrid key={String(all)} tf="D" label="Recently listed charts" items={items} />
      ) : (
        <table className="gn-table">
          <thead>
            <tr>
              <th scope="col">Stock</th>
              <th scope="col">Price</th>
              <th scope="col">Change</th>
              <th scope="col">Listed</th>
              <th scope="col" title="Since the close of its first day">Since listing</th>
              <th scope="col">From its high</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.symbol} onClick={(e) => pickChart(e, "NSE", l.symbol)}>
                <td className="gn-stock">
                  <StockLogo symbol={l.symbol} size={36} />
                  <span className="gn-who">
                    <span className="gn-line">
                      <Link className="gn-sym" href={chartUrl("NSE", l.symbol)} prefetch={false} title={l.name} onClick={(e) => pickChart(e, "NSE", l.symbol)}>
                        {l.symbol}
                      </Link>
                      <WatchStar demo={demo} exchange="NSE" symbol={l.symbol} />
                    </span>
                    <span className="gn-sub">
                      <span className="gn-mark gn-on-phone">Listed {shortDate(l.date)}</span>
                      {l.sme && <span className="gn-mark" title="Small-company board: bought and sold in lots, and harder to sell">SME</span>}
                      <span className="gn-mark gn-name">{l.name}</span>
                    </span>
                  </span>
                </td>
                <td>₹{money.format(l.price)}</td>
                <td><Change v={l.change} /></td>
                <td>{shortDate(l.date)}</td>
                <td><Change v={l.since} /></td>
                <td>{l.off < 0.05 ? "At its high" : `${l.off.toFixed(1)}% below`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="gn-foot">Doing well: above its 10 and 20 day averages and within 10% of its highest price since listing, at least 10 days old, above ₹20 and trading ₹1 crore a day. New listings swing hard. For study, not a recommendation.</p>
    </div>
  );
}
