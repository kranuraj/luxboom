"use client";

import { ChartCandlestick, ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSlide } from "@/lib/motion";
import { readChartChoice, writeChartChoice, type ChartChoiceValue } from "@/components/ChartPicker";

const OPTIONS: [ChartChoiceValue, string, typeof ChartCandlestick][] = [
  ["lux", "LuxChart", ChartCandlestick],
  ["tv", "TradingView", ExternalLink],
];

/** Which chart a stock name opens, for this member on this device. LuxChart unless they pick TradingView. */
export function ChartChoice() {
  const [v, setV] = useState<ChartChoiceValue>("lux");
  useEffect(() => setV(readChartChoice()), []);
  const row = useRef<HTMLDivElement>(null);
  useSlide(row);
  return (
    <div className="theme-switch" ref={row} role="radiogroup" aria-label="Stock names open">
      {OPTIONS.map(([k, label, Icon]) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={v === k}
          onClick={() => {
            setV(k);
            writeChartChoice(k);
          }}
        >
          <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
