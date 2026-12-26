"use client";

import "./chart.css";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PhoneNav, type PhoneSection } from "@/components/PhoneNav";
import { StockLogo } from "@/components/StockLogo";
import { cache, readMeSnapshot } from "@/lib/client-data";
import { isDemo } from "@/lib/config";
import { screenerHref } from "@/lib/kept";
import { lastList } from "@/lib/section";

/** The chart's frame while its candles are on the way: the stock's name, and (phones) the bottom bar, in full use. */
export function ChartWaiting() {
  const symbol = decodeURIComponent(String(useParams<{ symbol?: string }>().symbol ?? "")).toUpperCase();
  const [themes, setThemes] = useState(isDemo);
  const [hrefs, setHrefs] = useState<Partial<Record<PhoneSection, string>>>({ today: "/", setups: "/?tab=breakout", themes: "/?tab=themes", menu: "/?menu=1" });
  useEffect(() => {
    const me = cache.me ?? readMeSnapshot();
    setThemes(isDemo || Boolean(me?.isAdmin || me?.themesVisible));
    setHrefs({ today: screenerHref("today"), setups: screenerHref(lastList()), themes: screenerHref("themes"), menu: "/?menu=1" });
  }, []);
  return (
    <div className="chart-page ct-waiting">
      <header className="ct-head">
        <StockLogo symbol={symbol} size={28} />
        <strong>{symbol}</strong>
      </header>
      <div className="ct-waiting-body" role="status">
        <span className="sr-only">Loading the chart</span>
      </div>
      <PhoneNav section="chart" showThemes={themes} hrefs={hrefs} />
    </div>
  );
}
