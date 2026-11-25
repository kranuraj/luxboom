import {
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
const ICONS: Record<ToolId | "cursor", { Icon: LucideIcon; rotate?: number }> = {
  cursor: { Icon: MousePointer2 },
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

export function ToolIcon({ id }: { id: ToolId | "cursor" }) {
  const { Icon, rotate } = ICONS[id];
  return <Icon size={18} strokeWidth={1.8} aria-hidden="true" style={rotate ? { transform: `rotate(${rotate}deg)` } : undefined} />;
}
