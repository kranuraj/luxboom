/** A price the way the lists write it: Indian commas, always two decimals. */
export const price = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** A change in percent, with a plus or a true minus sign (as wide as the plus, so columns line up). */
export const change = (v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const n = Math.abs(v).toFixed(2);
  return `${Number(n) === 0 ? "" : v > 0 ? "+" : "−"}${n}%`;
};

/** A score with one decimal and the same true minus sign. */
export const score = (v: number) => {
  const n = Math.abs(v).toFixed(1);
  return `${v < 0 && Number(n) !== 0 ? "−" : ""}${n}`;
};
