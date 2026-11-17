/** The owner's ADR framework: five bands, each with its own colour. */
export type AdrBand = "skip" | "average" | "good" | "sweet" | "high";

export const ADR_BANDS: { band: AdrBand; label: string; from: number }[] = [
  { band: "high", label: "High risk, high reward", from: 8 },
  { band: "sweet", label: "Sweet spot", from: 5 },
  { band: "good", label: "Good", from: 3 },
  { band: "average", label: "Average", from: 2 },
  { band: "skip", label: "Skip", from: -Infinity },
];

/** <2% skip · 2–3% average · 3–5% good · 5–8% sweet spot · 8%+ high risk, high reward. */
export function adrBand(adr: number) {
  return ADR_BANDS.find((b) => adr >= b.from)!;
}
