/** RSI (14) as a pill: green at 55 and above (strong), red below 45 (weak), plain in between. */
export function RsiPill({ value }: { value: number | null | undefined }) {
  if (value == null) return <>—</>;
  const tone = value >= 55 ? "rsi-pos" : value < 45 ? "rsi-neg" : "rsi-mid";
  return <span className={`rsi-pill ${tone}`}>{value.toFixed(1)}</span>;
}
