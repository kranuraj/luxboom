import {
  Brush,
  CircleDot,
  Crosshair,
  Smile,
  Spline,
  AlignJustify,
  AlignLeft,
  ArrowUpRight,
  Circle,
  MousePointer2,
  Rows3,
  Tag,
  Triangle,
  Type,
  type LucideIcon,
} from "lucide-react";
import type { ToolId } from "./tools";

// Drawing tool icons: the same icon set, size and stroke as the chart's other menus.
export type CursorMode = "cross" | "pointer" | "demo";
/** Line tools drawn like TradingView's: the line with small open circles for its anchor points. */
type LineIconProps = { size?: number; strokeWidth?: number; style?: React.CSSProperties };
function lineIcon(paths: string, dots: [number, number][]) {
  const C = ({ size = 18, strokeWidth = 1.8, style }: LineIconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" style={style} aria-hidden="true">
      <path d={paths} />
      {dots.map(([x, y]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r={2.1} fill="var(--bg, #fff)" />
      ))}
    </svg>
  );
  return C as unknown as LucideIcon;
}
// Each segment stops at its circle's edge, so the circles stay open.
const TrendLineIcon = lineIcon("M6.2 17.8L17.8 6.2", [[4.7, 19.3], [19.3, 4.7]]);
const RayIcon = lineIcon("M5.8 18.2l3.4-3.4M11.8 12.2l3.4-3.4M17.8 6.2L21 3", [[4.3, 19.7], [10.5, 13.5], [16.5, 7.5]]);
const HLineIcon = lineIcon("M2.5 12h7.4M14.1 12h7.4", [[12, 12]]);
const HRayIcon = lineIcon("M7.1 12h14.4", [[5, 12]]);
const VLineIcon = lineIcon("M12 2.5v7.4M12 14.1v7.4", [[12, 12]]);
/** Parallel channel: two parallel lines, each with an open circle at its lower end, one at the top. */
const ParallelIcon = lineIcon("M6 15L15 6M8.5 20.5l4.5-4.5M16 13l4.5-4.5", [[4.5, 16.5], [16.5, 4.5], [14.5, 14.5]]);
/** Rectangle: a square with open circles at its corners. */
const RectIcon = lineIcon("M7.1 5h9.8M7.1 19h9.8M5 7.1v9.8M19 7.1v9.8", [[5, 5], [19, 5], [5, 19], [19, 19]]);
/** Path: a zig-zag through open circles, ending in an arrow. */
const PathIcon = lineIcon("M2.5 16.5l3.7-4.1M8.4 12.3l3.3 3.1M13.6 15.3L21 8M16.5 8H21v4.5", [[7.3, 11.2], [12.6, 16.4]]);
/** Circle: a circle with its centre and a handle on its edge. */
const CircleIcon = (({ size = 18, strokeWidth = 1.8, style }: LineIconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" style={style} aria-hidden="true">
    <circle cx="11" cy="12" r="8" />
    <circle cx="11" cy="12" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="19" cy="12" r="2.1" fill="var(--bg, #fff)" />
  </svg>
)) as unknown as LucideIcon;
/** Date and price range: a box with arrows across and up. */
const DateRangeIcon = (({ size = 18, strokeWidth = 1.8, style }: LineIconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden="true">
    <rect x="3.5" y="3.5" width="17" height="17" rx="1" strokeDasharray="2 2.2" />
    <path d="M6.5 14h11M15 11.5l2.5 2.5-2.5 2.5M10 17.5v-11M7.5 9L10 6.5 12.5 9" />
  </svg>
)) as unknown as LucideIcon;
/** Anchored VWAP: two candles with a line rising through them from an anchor circle. */
const AvwapIcon = (({ size = 18, strokeWidth = 1.8, style }: LineIconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" style={style} aria-hidden="true">
    <path d="M10 4v3.5M10 15.5V19M16 3v3M16 13v3M6.2 16.6l14.3-8.8" />
    <rect x="8" y="7.5" width="4" height="8" rx="0.5" />
    <rect x="14" y="6" width="4" height="7" rx="0.5" />
    <circle cx="4.4" cy="17.7" r="2.1" fill="var(--bg, #fff)" />
  </svg>
)) as unknown as LucideIcon;
/** Fixed range volume profile: rows of bars from a post, and the range's two end posts. */
const FrvpIcon = (({ size = 18, strokeWidth = 1.8, style }: LineIconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden="true">
    <path d="M4 3v14.4M4 4h4v3.5H4M4 7.5h7V11H4M4 11h4v3.5H4M19 7.1V21" />
    <circle cx="4" cy="19.5" r="2.1" fill="var(--bg, #fff)" />
    <circle cx="19" cy="5" r="2.1" fill="var(--bg, #fff)" />
  </svg>
)) as unknown as LucideIcon;
/** Anchored volume profile: an anchor circle leading into rows of bars that run right. */
const AvpIcon = (({ size = 18, strokeWidth = 1.8, style }: LineIconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden="true">
    <path d="M20.5 3.5v17M20.5 5h-4v3.5h4M20.5 8.5h-7.5V12h7.5M20.5 12h-4v3.5h4M5.1 10.25h7.9" />
    <circle cx="3" cy="10.25" r="2.1" fill="var(--bg, #fff)" />
  </svg>
)) as unknown as LucideIcon;

const ICONS: Record<ToolId | "cursor" | CursorMode, { Icon: LucideIcon; rotate?: number }> = {
  cursor: { Icon: MousePointer2 },
  cross: { Icon: Crosshair },
  pointer: { Icon: MousePointer2 },
  demo: { Icon: CircleDot },
  lbPath: { Icon: PathIcon },
  lbCurve: { Icon: Spline },
  lbRange: { Icon: PriceRangeIcon as unknown as LucideIcon },
  lbMove: { Icon: PriceMoveIcon as unknown as LucideIcon },
  lbBrush: { Icon: Brush },
  lbEmoji: { Icon: Smile },
  segment: { Icon: TrendLineIcon },
  rayLine: { Icon: RayIcon },
  horizontalStraightLine: { Icon: HLineIcon },
  horizontalRayLine: { Icon: HRayIcon },
  priceLine: { Icon: Tag },
  parallelStraightLine: { Icon: ParallelIcon },
  fibonacciLine: { Icon: AlignJustify },
  rect: { Icon: RectIcon },
  lbText: { Icon: Type },
  verticalStraightLine: { Icon: VLineIcon },
  lbDateRange: { Icon: DateRangeIcon },
  lbAvwap: { Icon: AvwapIcon },
  lbFrvp: { Icon: FrvpIcon },
  lbAvp: { Icon: AvpIcon },
  priceChannelLine: { Icon: Rows3 },
  fibonacciExtension: { Icon: AlignLeft },
  arrow: { Icon: ArrowUpRight },
  triangle: { Icon: Triangle },
  circle: { Icon: CircleIcon },
};

/** TradingView's price range: two levels with a two-way arrow between them. */
function PriceMoveIcon({ size, strokeWidth, style }: { size?: number | string; strokeWidth?: number | string; style?: React.CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden="true">
      <path d="M5 20V8h14" />
      <circle cx="5" cy="20" r="1.6" />
      <circle cx="19" cy="8" r="1.6" />
      <path d="M9 4.5h6" />
    </svg>
  );
}

function PriceRangeIcon({ size, strokeWidth, style }: { size?: number | string; strokeWidth?: number | string; style?: React.CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden="true">
      <path d="M4 3.5h16M4 20.5h16M12 6.5v11M9 9l3-2.5L15 9M9 15l3 2.5 3-2.5" />
    </svg>
  );
}

export function ToolIcon({ id, size = 18 }: { id: ToolId | "cursor" | CursorMode; size?: number }) {
  const { Icon, rotate } = ICONS[id];
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" style={rotate ? { transform: `rotate(${rotate}deg)` } : undefined} />;
}
