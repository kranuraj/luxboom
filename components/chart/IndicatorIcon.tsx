// One small monogram per indicator (LB, PA, RS, LV), drawn as an outlined rounded square in the
// chart's icon style. Used in the Indicators menu and on the right strip.
export type IndicatorId = "boom" | "pac" | "cp" | "avwap" | "rs" | "dvrs" | "rsi" | "vol" | "sqz" | "chan" | "aura" | "stage" | "tp" | "tight";

const LETTERS: Record<IndicatorId, string> = { boom: "LB", pac: "PA", cp: "CP", avwap: "AV", rs: "RS", dvrs: "DV", rsi: "RSI", vol: "LV", sqz: "SQ", chan: "DC", aura: "LR", stage: "SA", tp: "TP", tight: "TN" };

export function IndicatorIcon({ id, size = 16 }: { id: IndicatorId; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="ind-icon">
      <rect x="2.5" y="3.5" width="19" height="17" rx="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <text x="12" y="12.6" textAnchor="middle" dominantBaseline="middle" fontSize={LETTERS[id].length > 2 ? 7.2 : 9.5} fontWeight="700" fill="currentColor" style={{ letterSpacing: "-0.03em", fontFamily: "inherit" }}>
        {LETTERS[id]}
      </text>
    </svg>
  );
}
