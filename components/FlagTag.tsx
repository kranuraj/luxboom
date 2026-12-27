"use client";

import { useEffect, useState } from "react";
import { loadAllSurveillance, type Measure } from "@/lib/surveillance";
import { isDemo } from "@/lib/config";
import "./flag-tag.css";

/** The surveillance badge beside a stock in a list (the chart's badge explains it). Nothing for most stocks. */
export function FlagTag({ exchange, symbol }: { exchange: string; symbol: string }) {
  const [found, setFound] = useState<Measure[] | null>(null);
  useEffect(() => {
    let live = true;
    setFound(null);
    if (exchange === "NSE") loadAllSurveillance(isDemo).then((m) => live && setFound(m.get(symbol) ?? null), () => {});
    return () => {
      live = false;
    };
  }, [exchange, symbol]);
  if (!found?.length) return null;
  const titles = found.map((m) => m.title).join(", ");
  return (
    <span className="flag-tag" title={titles}>
      <span aria-hidden="true">{found[0].short}</span>
      <span className="sr-only">{titles}</span>
    </span>
  );
}
