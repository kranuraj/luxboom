import { Blocks, ChartColumnIncreasing, ChartSpline, Gem, type LucideIcon } from "lucide-react";

// One plain line icon per indicator: LuxBoom's signal diamonds, price action's order blocks, LuxRS's
// relative-strength line, LuxVol's volume columns. Used in the Indicators menu and the right strip.
export type IndicatorId = "boom" | "pac" | "rs" | "vol";

const ICONS: Record<IndicatorId, LucideIcon> = { boom: Gem, pac: Blocks, rs: ChartSpline, vol: ChartColumnIncreasing };

export function IndicatorIcon({ id, size = 16 }: { id: IndicatorId; size?: number }) {
  const Icon = ICONS[id];
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" className="ind-icon" />;
}
