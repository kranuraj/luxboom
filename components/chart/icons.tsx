import {
  Brush,
  CircleDot,
  Crosshair,
  Smile,
  Spline,
  Waypoints,
  AlignJustify,
  AlignLeft,
  ArrowUpRight,
  Circle,
  Equal,
  MousePointer2,
  RectangleHorizontal,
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

const ICONS: Record<ToolId | "cursor" | CursorMode, { Icon: LucideIcon; rotate?: number }> = {
  cursor: { Icon: MousePointer2 },
  cross: { Icon: Crosshair },
  pointer: { Icon: MousePointer2 },
  demo: { Icon: CircleDot },
  lbPath: { Icon: Waypoints },
  lbCurve: { Icon: Spline },
  lbRange: { Icon: PriceRangeIcon as unknown as LucideIcon },
  lbBrush: { Icon: Brush },
  lbEmoji: { Icon: Smile },
  segment: { Icon: TrendLineIcon },
  rayLine: { Icon: RayIcon },
  horizontalStraightLine: { Icon: HLineIcon },
  horizontalRayLine: { Icon: HRayIcon },
  priceLine: { Icon: Tag },
  parallelStraightLine: { Icon: Equal, rotate: -30 },
  fibonacciLine: { Icon: AlignJustify },
  rect: { Icon: RectangleHorizontal },
  lbText: { Icon: Type },
  verticalStraightLine: { Icon: VLineIcon },
  priceChannelLine: { Icon: Rows3 },
  fibonacciExtension: { Icon: AlignLeft },
  arrow: { Icon: ArrowUpRight },
  triangle: { Icon: Triangle },
  circle: { Icon: Circle },
};

/** TradingView's price range: two levels with a two-way arrow between them. */
function PriceRangeIcon({ size, strokeWidth, style }: { size?: number | string; strokeWidth?: number | string; style?: React.CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden="true">
      <path d="M4 3.5h16M4 20.5h16M12 6.5v11M9 9l3-2.5L15 9M9 15l3 2.5 3-2.5" />
    </svg>
  );
}

export function ToolIcon({ id }: { id: ToolId | "cursor" | CursorMode }) {
  const { Icon, rotate } = ICONS[id];
  return <Icon size={18} strokeWidth={1.8} aria-hidden="true" style={rotate ? { transform: `rotate(${rotate}deg)` } : undefined} />;
}
