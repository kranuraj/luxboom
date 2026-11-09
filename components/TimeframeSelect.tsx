"use client";

import { ChevronDown } from "lucide-react";
import type { Timeframe } from "@/lib/types";

/** Daily / Weekly candles for the signal and RS tabs. */
export function TimeframeSelect({ value, onChange }: { value: Timeframe; onChange: (tf: Timeframe) => void }) {
  return (
    <label className="chip timeframe-select" title="Candle timeframe for the signals">
      <span className="sr-only">Timeframe</span>
      <select value={value} onChange={(e) => onChange(e.target.value === "W" ? "W" : "D")}>
        <option value="D">Daily</option>
        <option value="W">Weekly</option>
      </select>
      <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
    </label>
  );
}
