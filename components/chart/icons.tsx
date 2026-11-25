import type { ToolId } from "./tools";

// Drawing tool icons in the TradingView manner: hairline strokes on a 28px grid, with hollow round
// anchors where the drawing's handles sit. Drawn for LuxBoom (not copied artwork).
const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.1, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
/** A hollow anchor (handle) point. */
const A = ({ cx, cy }: { cx: number; cy: number }) => <circle cx={cx} cy={cy} r={2.1} fill="var(--bg, #fff)" stroke="currentColor" strokeWidth={1.1} />;

const ICONS: Record<ToolId | "cursor", React.ReactNode> = {
  // Crosshair cursor (TradingView's default pointer on the chart).
  cursor: (
    <>
      <path {...S} d="M14 5v7M14 16v7M5 14h7M16 14h7" />
      <circle cx={14} cy={14} r={0.9} fill="currentColor" />
    </>
  ),
  segment: (
    <>
      <path {...S} d="M7.5 20.5l13-13" />
      <A cx={6} cy={22} />
      <A cx={22} cy={6} />
    </>
  ),
  rayLine: (
    <>
      <path {...S} d="M7.5 20.5L25 3" />
      <A cx={6} cy={22} />
      <A cx={14} cy={14} />
    </>
  ),
  horizontalStraightLine: (
    <>
      <path {...S} d="M3 14h8.9M16.1 14H25" />
      <A cx={14} cy={14} />
    </>
  ),
  horizontalRayLine: (
    <>
      <path {...S} d="M8.1 14H25" />
      <A cx={6} cy={14} />
    </>
  ),
  priceLine: (
    <>
      <path {...S} d="M8.1 15H16" />
      <path {...S} d="M16 11.5h8.5v7H16l-2-3.5z" />
      <A cx={6} cy={15} />
    </>
  ),
  verticalStraightLine: (
    <>
      <path {...S} d="M14 3v8.9M14 16.1V25" />
      <A cx={14} cy={14} />
    </>
  ),
  parallelStraightLine: (
    <>
      <path {...S} d="M4 17.5l17-10M7 23l17-10" />
      <A cx={6} cy={16.3} />
      <A cx={19} cy={8.7} />
      <A cx={22} cy={14.2} />
    </>
  ),
  priceChannelLine: (
    <>
      <path {...S} d="M3.5 17.5l21-9M3.5 24l21-9" />
      <path {...S} d="M3.5 20.75l21-9" strokeDasharray="2 2.2" />
      <A cx={6} cy={16.4} />
      <A cx={22} cy={9.6} />
    </>
  ),
  fibonacciLine: (
    <>
      <path {...S} d="M4 6h20M4 11.3h20M4 16.7h20M4 22h20" />
      <path {...S} d="M8.5 20.5l11-13" strokeDasharray="2 2.2" />
      <A cx={7} cy={22} />
      <A cx={21} cy={6} />
    </>
  ),
  fibonacciExtension: (
    <>
      <path {...S} d="M12 5h13M12 11h13M12 17h13" />
      <path {...S} d="M3.5 23.5l4.5-9 4 5" />
      <A cx={3.5} cy={23.5} />
      <A cx={8} cy={14.5} />
      <A cx={12} cy={19.5} />
    </>
  ),
  rect: (
    <>
      <rect {...S} x={6} y={8} width={16} height={12} />
      <A cx={6} cy={8} />
      <A cx={22} cy={20} />
    </>
  ),
  circle: (
    <>
      <circle {...S} cx={14} cy={14} r={8.5} />
      <A cx={14} cy={14} />
      <A cx={22.5} cy={14} />
    </>
  ),
  triangle: (
    <>
      <path {...S} d="M14 6.5l8.2 14.3H5.8z" />
      <A cx={14} cy={6.5} />
      <A cx={22.2} cy={20.8} />
      <A cx={5.8} cy={20.8} />
    </>
  ),
  arrow: (
    <>
      <path {...S} d="M8 20l13-13m0 0h-7m7 0v7" />
      <A cx={6.5} cy={21.5} />
    </>
  ),
  lbText: <path {...S} d="M8 8.5V6.5h12v2M14 6.5v15M11 21.5h6" />,
};

export function ToolIcon({ id }: { id: ToolId | "cursor" }) {
  return (
    <svg width={24} height={24} viewBox="0 0 28 28" aria-hidden="true">
      {ICONS[id]}
    </svg>
  );
}
