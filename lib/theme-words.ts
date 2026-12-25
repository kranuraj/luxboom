import type { ThemePeriod } from "@/lib/themes";

export const PERIOD_WORDS: Record<ThemePeriod, string> = { d: "today", t: "over 3 days", w: "over 1 week", m: "over 1 month", q: "over 3 months" };

/** "+2.76%" / "−0.40%" with a true minus sign. */
export function pct(n: number | null | undefined, places = 2) {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(places)}%`;
}

export function signedNum(n: number, places = 1) {
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(places)}`;
}

export const tone = (n: number | null | undefined) => (n == null || n === 0 ? "flat" : n > 0 ? "up" : "down");
