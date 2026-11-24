import type { ToolId } from "./tools";

// Drawing tool icons, in the familiar charting style: thin strokes, small handle dots.
const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const H = ({ cx, cy }: { cx: number; cy: number }) => <circle cx={cx} cy={cy} r={1.8} fill="currentColor" stroke="none" />;

const ICONS: Record<ToolId | "cursor", React.ReactNode> = {
  cursor: <path {...S} d="M5 3l10 6.5-4.6 1.1 2.6 5-1.8.9-2.6-5L5 15z" />,
  segment: (
    <>
      <path {...S} d="M4.5 15.5l11-11" />
      <H cx={4.5} cy={15.5} />
      <H cx={15.5} cy={4.5} />
    </>
  ),
  rayLine: (
    <>
      <path {...S} d="M4.5 15.5L18 2" />
      <H cx={4.5} cy={15.5} />
      <H cx={11} cy={9} />
    </>
  ),
  horizontalStraightLine: (
    <>
      <path {...S} d="M2 10h16" />
      <H cx={10} cy={10} />
    </>
  ),
  horizontalRayLine: (
    <>
      <path {...S} d="M5 10h13" />
      <H cx={5} cy={10} />
    </>
  ),
  priceLine: (
    <>
      <path {...S} d="M3 11h9" />
      <path {...S} d="M12 8.5h5.5v5H12l-1.5-2.5z" />
      <H cx={3} cy={11} />
    </>
  ),
  verticalStraightLine: (
    <>
      <path {...S} d="M10 2v16" />
      <H cx={10} cy={10} />
    </>
  ),
  parallelStraightLine: (
    <>
      <path {...S} d="M2.5 12.5l11-8M6.5 16.5l11-8" />
      <H cx={4.5} cy={11} />
      <H cx={11.5} cy={6} />
    </>
  ),
  priceChannelLine: (
    <>
      <path {...S} d="M2.5 13l15-7M2.5 17l15-7" strokeDasharray="0" />
      <path {...S} d="M2.5 15l15-7" strokeDasharray="2 2" />
    </>
  ),
  fibonacciLine: (
    <>
      <path {...S} d="M3 4h14M3 8h14M3 12h14M3 16h14" />
      <H cx={5} cy={16} />
      <H cx={15} cy={4} />
    </>
  ),
  fibonacciExtension: (
    <>
      <path {...S} d="M8 4h10M8 9h10M8 14h10" />
      <path {...S} d="M2.5 16l3-6 2.5 3" />
    </>
  ),
  rect: (
    <>
      <rect {...S} x={3.5} y={5} width={13} height={10} rx={0.5} />
      <H cx={3.5} cy={5} />
      <H cx={16.5} cy={15} />
    </>
  ),
  circle: <circle {...S} cx={10} cy={10} r={6.5} />,
  triangle: <path {...S} d="M10 3.5l7 12.5H3z" />,
  arrow: <path {...S} d="M4 16L16 4m0 0h-6m6 0v6" />,
  lbText: <path {...S} d="M4.5 5V3.5h11V5M10 3.5v13M7.5 16.5h5" />,
};

export function ToolIcon({ id }: { id: ToolId | "cursor" }) {
  return (
    <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden="true">
      {ICONS[id]}
    </svg>
  );
}
