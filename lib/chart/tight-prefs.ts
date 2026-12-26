// The Tight pivots settings a member can change, as the chart keeps them. The sums are on the server
// (lib/chart/tight.ts), which checks what it is sent again.
export type TightInputs = {
  /** How many of the latest lines to show (0: all). */
  show: number;
  level: number;
  look: number;
  end: "adr" | "pct";
  adr: number;
  pct: number;
  merge: number;
  dash: "solid" | "dashed" | "dotted";
  /** The price written over each line. */
  price: boolean;
};
export const TIGHT_IN: TightInputs = { show: 3, level: 15, look: 15, end: "adr", adr: 1, pct: 2, merge: 0.6, dash: "solid", price: false };
export const TIGHT_SHOWN = [1, 2, 3, 5, 10, 0];
/** The ones the server works with. */
export const TIGHT_SUMS = ["level", "look", "end", "adr", "pct", "merge"] as const;
/** Smallest, largest and step of each number. */
export const TIGHT_RANGE = { level: [1, 50, 1], look: [5, 100, 1], adr: [0.1, 5, 0.1], pct: [0.1, 50, 0.5], merge: [0, 10, 0.1] } as const;

export function cleanTightIn(raw: unknown): TightInputs | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Partial<TightInputs>;
  const n = (k: keyof typeof TIGHT_RANGE) => {
    const v = r[k];
    return typeof v === "number" && Number.isFinite(v) ? Math.min(TIGHT_RANGE[k][1], Math.max(TIGHT_RANGE[k][0], v)) : TIGHT_IN[k];
  };
  return {
    show: TIGHT_SHOWN.includes(r.show as number) ? (r.show as number) : TIGHT_IN.show,
    level: n("level"),
    look: Math.round(n("look")),
    end: r.end === "pct" ? "pct" : "adr",
    adr: n("adr"),
    pct: n("pct"),
    merge: n("merge"),
    dash: r.dash === "dashed" || r.dash === "dotted" ? r.dash : "solid",
    price: r.price === true,
  };
}
