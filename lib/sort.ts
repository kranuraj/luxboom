/** Column sorting shared by the screener tabs: rows sort within each day, never across days. */
export type SortDir = "desc" | "asc";
export type SortState<K extends string> = { key: K; dir: SortDir } | null;

/** Tap cycle: high to low, then low to high, then off. */
export function nextSort<K extends string>(cur: SortState<K>, key: K): SortState<K> {
  return !cur || cur.key !== key ? { key, dir: "desc" } : cur.dir === "desc" ? { key, dir: "asc" } : null;
}

/** How bullish the EMA order is: how many of the six pairs have the shorter EMA above the longer (6 = stacked). */
export function emaScore(order: number[]) {
  let n = 0;
  for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) if (order[i] < order[j]) n++;
  return n;
}

/** Compares two values in the chosen direction, blanks last; 0 when equal. */
export function byValue(va: number | null, vb: number | null, dir: SortDir) {
  if (va == null || vb == null) return va != null ? -1 : vb != null ? 1 : 0;
  return va === vb ? 0 : dir === "desc" ? vb - va : va - vb;
}
