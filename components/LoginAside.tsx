import { ChartCandlestick, Layers, MonitorSmartphone, ScanSearch } from "lucide-react";

const POINTS = [
  { icon: ScanSearch, title: "Fresh setups, already sorted", text: "GD, GD Breakout and retest lists for NSE and BSE, updated through the market day." },
  { icon: Layers, title: "See which themes are leading", text: "Sectors ranked side by side, with the market mood at a glance." },
  { icon: ChartCandlestick, title: "Charts that keep your work", text: "Your drawings are saved to your account, and only you can see them." },
  { icon: MonitorSmartphone, title: "The same on every screen", text: "Phone, tablet or computer, in light or dark." },
];

// Made-up candles for the picture: [open, close, low, high], larger is higher.
const CANDLES = [
  [30, 38, 26, 41], [38, 34, 30, 42], [34, 44, 32, 47], [44, 52, 41, 54], [52, 48, 44, 56], [48, 45, 41, 51],
  [45, 50, 42, 53], [50, 47, 43, 53], [47, 51, 44, 54], [51, 49, 45, 54], [49, 53, 46, 55], [53, 70, 51, 73],
  [70, 76, 67, 79], [76, 73, 69, 80], [73, 84, 71, 87], [84, 90, 81, 94],
] as const;
const BREAKOUT = 11;
const x = (i: number) => 14 + i * 24;
const y = (v: number) => 176 - v * 1.7;
const line = CANDLES.map(([, close], i) => `${i ? "L" : "M"}${x(i)} ${y(close - 9 - i * 0.35)}`).join(" ");

/** The sign-in page's left side: what LuxBoom does, in four pointers, over a sample chart. */
export function LoginAside() {
  return (
    <aside className="lx-aside" aria-label="About LuxBoom">
      <div className="lx-copy">
        <h2>Less searching. More time with the right charts.</h2>
        <ul className="lx-points">
          {POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <span className="lx-icon">
                <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span>
                <strong>{title}</strong>
                <span className="lx-text">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="lx-shot" aria-hidden="true">
        <div className="lx-shot-head">
          <span className="lx-shot-name">Sample chart</span>
          <span className="lx-shot-tag">GD Breakout</span>
        </div>
        <svg viewBox="0 0 388 178" preserveAspectRatio="xMidYMid meet">
          {[36, 80, 124].map((v) => (
            <line key={v} x1="0" x2="388" y1={v} y2={v} className="lx-grid" />
          ))}
          <path d={line} className="lx-ema" />
          {CANDLES.map(([open, close, low, high], i) => (
            <g key={i} className={i === BREAKOUT ? "lx-hot" : close >= open ? "lx-up" : "lx-down"}>
              <line x1={x(i)} x2={x(i)} y1={y(high)} y2={y(low)} />
              <rect x={x(i) - 6} width="12" rx="2" y={y(Math.max(open, close))} height={Math.abs(open - close) * 1.7} />
            </g>
          ))}
          <path d={`M${x(BREAKOUT)} ${y(45)}l6 6-6 6-6-6z`} className="lx-mark" />
        </svg>
      </div>
    </aside>
  );
}
