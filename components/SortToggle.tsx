"use client";

import { ArrowDownWideNarrow, ArrowUpNarrowWide } from "lucide-react";

/** One tap flips a list: strongest first (default) or weakest first. Shows an arrow icon and "Sort". */
export function SortToggle({ reversed, onToggle }: { reversed: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="chip sort-direction"
      aria-pressed={reversed}
      aria-label={reversed ? "Sort: weakest first. Tap for strongest first" : "Sort: strongest first. Tap for weakest first"}
      onClick={onToggle}
    >
      {reversed ? <ArrowUpNarrowWide size={15} strokeWidth={2} aria-hidden="true" /> : <ArrowDownWideNarrow size={15} strokeWidth={2} aria-hidden="true" />}
      <span>Sort</span>
    </button>
  );
}
