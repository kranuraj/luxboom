import {
  Brush,
  CircleDot,
  Crosshair,
  Smile,
  Spline,
  Waypoints,
  AlignJustify,
  AlignLeft,
  ArrowRight,
  ArrowUpRight,
  Circle,
  Equal,
  Minus,
  MousePointer2,
  MoveUpRight,
  RectangleHorizontal,
  Rows3,
  SeparatorVertical,
  Slash,
  Tag,
  Triangle,
  Type,
  type LucideIcon,
} from "lucide-react";
import type { ToolId } from "./tools";

// Drawing tool icons: the same icon set, size and stroke as the chart's other menus.
export type CursorMode = "cross" | "pointer" | "demo";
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
  segment: { Icon: Slash },
  rayLine: { Icon: MoveUpRight },
  horizontalStraightLine: { Icon: Minus },
  horizontalRayLine: { Icon: ArrowRight },
  priceLine: { Icon: Tag },
  parallelStraightLine: { Icon: Equal, rotate: -30 },
  fibonacciLine: { Icon: AlignJustify },
  rect: { Icon: RectangleHorizontal },
  lbText: { Icon: Type },
  verticalStraightLine: { Icon: SeparatorVertical },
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
