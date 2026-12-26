import type { DeepPartial, Styles } from "klinecharts";

export type ChartTheme = "light" | "dark";

/** The indicators' own colours (from the Pine defaults), with dark-theme versions where needed. */
export function palette(theme: ChartTheme) {
  const dark = theme === "dark";
  return {
    bg: dark ? "#0f1115" : "#ffffff",
    text: dark ? "#bcc1ca" : "#3d4452",
    muted: dark ? "#8c939f" : "#626a78",
    grid: dark ? "#1d2027" : "#f0f2f5",
    rule: dark ? "#272b33" : "#e6e8ec",
    tableBg: dark ? "#0f1115" : "#ffffff", // solid, so lines and candles behind never show through
    /** Table labels (ADR, RSI, TS…): plain black / light grey; values carry the colours. */
    label: dark ? "#d1d4dc" : "#131722",
    /** The scanner's ADR bands (lib/adr.ts), as text colours. */
    adr: {
      high: dark ? "#5cbf65" : "#1b6b2a",
      sweet: dark ? "#7fd48a" : "#2e7d32",
      good: dark ? "#b5cc5a" : "#6b8e23",
      average: dark ? "#e0b84a" : "#a07800",
      skip: dark ? "#f2717a" : "#c62828",
    } as Record<"high" | "sweet" | "good" | "average" | "skip", string>,
    tableRule: dark ? "#363b45" : "#e0e0e0",
    bull: dark ? "#5cbf65" : "#16a34a",
    bear: dark ? "#f2717a" : "#dc2626",
    neutral: dark ? "#a3a9b4" : "#4a4a4a",
    accent: "#2962ff",
    // LuxBoom
    ema: ["#808080", "#5C9DF6", "#66BB6B", "#F77C80"],
    greenDark: dark ? "#3fa648" : "#227728",
    greenLight: "#81C784",
    redDark: "#F85260",
    redLight: "#FBA1A4",
    greenLine: dark ? "#4caf50" : "#388E3C",
    redLine: "#F85260",
    purple: dark ? "#c45ad6" : "#9C27B0",
    golden: dark ? "rgba(140,150,255,0.10)" : "#EEF0FF",
    vol: {
      Hu: dark ? "#4f7cf5" : "#1948CD",
      Hd: dark ? "#d8414d" : "#B22833",
      Nu: "#66BB6B",
      Nd: "#F85260",
      Lu: dark ? "#3e6e45" : "#A5D6A7",
      Ld: dark ? "#9a6a2a" : "#FFB74D",
    } as Record<string, string>,
    ayqUp: dark ? "#5cbf65" : "#227728",
    ayqDown: dark ? "#f2717a" : "#B22833",
    channelLine: dark ? "rgba(150,150,150,0.8)" : "rgba(184,184,184,0.8)",
    // Price action.
    avwapBreakout: "#9c27b0",
    avwapDot: "#089981",
    avwapHigh: "#f23645",
    avwapLow: "#2962ff",
    pacBull: "#089981",
    pacBear: "#f23645",
    pacObBull: "#08998124",
    pacObBear: "#f2364524",
    pacIobBull: "#3179f526",
    pacIobBear: "#f77c8026",
    pacEqual: dark ? "#d1d4dc" : "#434651",
    pacPremium: "#f2364526",
    pacEquilibrium: "#878b9426",
    pacDiscount: "#08998126",
    pacFvgBull: "#00e67633",
    pacFvgBear: "#ff525233",
    auraFill: dark ? "#7c4dff1f" : "#7c4dff14",
    auraFill2: dark ? "#00bcd41f" : "#00bcd414",
    auraEdge: dark ? "#7c4dff59" : "#7c4dff40",
    // Stage analysis: one colour per stage (background is the same colour, very light).
    stage1: "#ffc107",
    stage2: "#26a65b",
    stage3: "#ff8000",
    stage4: "#e53935",
    stageBg: dark ? "1f" : "17",
    stageMaFlat: dark ? "#9598a1" : "#787b86",
    /** Only used when the member picks one; otherwise the box takes its stage's colour. */
    stageBox: dark ? "#9598a1" : "#787b86",
    channelOuter: dark ? "rgba(76,175,80,0.08)" : "rgba(76,175,80,0.05)",
    channelInner: dark ? "rgba(33,150,243,0.08)" : "rgba(33,150,243,0.05)",
    watermark: dark ? "#4a505b" : "#B0B0B0",
    // LuxRS
    rsStrongBull: "#04e404",
    rsWeakBull: dark ? "#64f3f3" : "#33c9c9",
    rsNeutral: "#928e8e",
    rsWeakBear: "#fc9a9a",
    rsStrongBear: "#ff0000",
    rsFast: "rgb(38,166,154)",
    rsSlow: "rgb(0,188,212)",
    cloudUp: "rgba(76,175,80,0.16)",
    cloudDown: "rgba(244,67,54,0.14)",
    bgBull: dark ? "rgba(166,234,166,0.10)" : "rgba(166,234,166,0.20)",
    bgBear: dark ? "rgba(244,151,151,0.10)" : "rgba(244,151,151,0.20)",
    bgNeutral: dark ? "rgba(162,156,156,0.04)" : "rgba(162,156,156,0.05)",
    crossBull: "rgb(38,166,154)",
    crossBear: "rgb(255,23,68)",
    // RS new high: a small solid green dot. RS new high before price (always on a new-high candle too):
    // a bigger see-through blue circle underneath, so both show as a dot inside a ring.
    rsNewHigh: "#4CAF50",
    rsBefore: "rgba(33,150,243,0.35)",
    // DVRS
    dvrsLine: "#26a65b",
    dvrsWeak: "#e53935",
    dvrsBgBull: dark ? "rgba(166,234,166,0.10)" : "rgba(166,234,166,0.20)",
    dvrsBgBear: dark ? "rgba(244,151,151,0.10)" : "rgba(244,151,151,0.20)",
    dvrsBgNeutral: dark ? "rgba(162,156,156,0.04)" : "rgba(162,156,156,0.05)",
    dvrsAvg: "#ff9800",
    dvrsAbove: dark ? "rgba(38,166,91,0.28)" : "rgba(38,166,91,0.20)",
    dvrsBelow: dark ? "rgba(229,57,53,0.28)" : "rgba(229,57,53,0.18)",
    dvrsUp: "#26a65b",
    dvrsDown: "#e53935",
    // The two dots: LuxRS's colours.
    dvrsNewHigh: "#4CAF50",
    dvrsBefore: "rgba(33,150,243,0.35)",
    // LuxBoom momentum mark: light, so it never competes with the Green and Red Dots
    momentum: dark ? "rgba(125,185,255,0.75)" : "rgba(80,150,240,0.55)",
    // Candle patterns
    cpEngulf: "#089981",
    cpEngulfBear: "#f23645",
    cpHammer: "#2962ff",
    cpHammerBear: "#e040fb",
    cpInside: "#ff9800",
    cpInsideFill: "rgba(255,152,0,0.12)",
    cpDouble: "#00897b",
    cpDoubleTop: "#e53935",
    cpVcp: dark ? "#9fa8da" : "#3949ab",
    // RSI
    rsiLine: "#7e57c2",
    rsiMa: "#f7a600",
    rsiBand: dark ? "rgba(126,87,194,0.10)" : "rgba(126,87,194,0.08)",
    rsiLevel: dark ? "#787b86" : "#9598a1",
    rsiOver: "rgba(242,54,69,0.18)",
    rsiUnder: "rgba(8,153,129,0.18)",
    // Tight pivots
    tpLine: dark ? "#5b8cff" : "#2962ff",
    tightLine: dark ? "#d1d4dc" : "#434651",
    tightZone: dark ? "rgba(91,140,255,0.22)" : "rgba(41,98,255,0.14)",
    // TTM Squeeze (the script's colours; its black dot is light grey on the dark theme)
    sqzUp: "#00bcd4",
    sqzUpFall: "#2962ff",
    sqzDown: "#ff5252",
    sqzDownRise: "#ffeb3b",
    sqzHigh: "#ff9800",
    sqzMid: "#ff5252",
    sqzLow: dark ? "#d1d4dc" : "#000000",
    sqzNone: "#4caf50",
    // LuxVol
    volUp: "rgb(76,175,80)",
    volDown: "rgb(255,82,82)",
    volLow: "#b2b5be",
    volPocket: "rgb(33,150,243)",
    volDry: "rgb(255,152,0)",
    volLowest: "rgb(255,152,0)",
    volSma: dark ? "#9aa1ad" : "rgb(60,60,60)",
    tblBlue: "rgb(33,150,243)",
    tblOrange: "rgb(245,124,0)",
  };
}

export type Palette = ReturnType<typeof palette>;

/** TradingView's chart font and price-scale colours. */
export const TV_FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Trebuchet MS', Roboto, Ubuntu, sans-serif";
export const AXIS_INK: Record<ChartTheme, string> = { light: "#131722", dark: "#d1d4dc" };
export const TV_UP = "#089981";
export const TV_DOWN = "#f23645";

/** KLineCharts styles for the whole chart in one theme. `volumeCandles` hides the stock candles so
 * LuxBoom can draw them in volume colours. */
/** `line`: a line through the closes instead of candles (TradingView's Line chart type). */
/** The member's own candle colours (Chart settings → Candles), used while LuxBoom is off. */
export type CandlePart = { on: boolean; up: string; down: string };
export type CandleColors = { body: CandlePart; border: CandlePart; wick: CandlePart };
export function defaultCandles(theme: ChartTheme): CandleColors {
  const p = palette(theme);
  const part = { on: true, up: p.vol.Nu, down: p.vol.Nd };
  return { body: { ...part }, border: { ...part }, wick: { ...part } };
}
const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
export function cleanCandles(raw: unknown): CandleColors | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, Partial<CandlePart> | undefined>;
  const out = {} as CandleColors;
  for (const k of ["body", "border", "wick"] as const) {
    const v = r[k];
    if (!v || typeof v.on !== "boolean" || typeof v.up !== "string" || typeof v.down !== "string" || !HEX.test(v.up) || !HEX.test(v.down)) return undefined;
    out[k] = { on: v.on, up: v.up, down: v.down };
  }
  return out;
}

export function chartStyles(theme: ChartTheme, volumeCandles: boolean, compact: boolean, logScale = false, kind: string = "candles", candles?: CandleColors): DeepPartial<Styles> {
  const p = palette(theme);
  const CLEAR = "rgba(0,0,0,0)";
  const c = candles ?? defaultCandles(theme);
  // LuxBoom on: it draws the candles itself, in its volume colours.
  const col = (part: CandlePart, up: boolean) => (volumeCandles || !part.on ? CLEAR : up ? part.up : part.down);
  // Bars have no body: with bodies switched off they take the wicks' colours.
  const main = kind === "bars" && !c.body.on ? { ...c.wick, on: true } : c.body;
  const up = col(main, true);
  const down = col(main, false);
  const font = TV_FONT;
  const axisText = { color: p.muted, size: compact ? 10 : 11, family: font };
  // The price scale the way TradingView draws it: its font, darker and a little larger
  // (every other step is made bold by axisFont.ts).
  const crossLine = { color: theme === "dark" ? "rgba(149,152,161,0.55)" : "rgba(149,152,161,0.75)", size: 1, style: "dashed", dashedValue: [5, 4] };
  const priceText = { color: AXIS_INK[theme], size: compact ? 11 : 12, family: TV_FONT, weight: 400 };
  return {
    // No grid: a plain background, as the owner prefers (LuxRS keeps its trend shading).
    grid: { show: false },
    candle: {
      type: kind === "line" ? "area" : kind === "bars" ? "ohlc" : "candle_solid",
      area: { lineSize: 2, lineColor: "#2962ff", value: "close", backgroundColor: [{ offset: 0, color: "rgba(41,98,255,0)" }, { offset: 1, color: "rgba(41,98,255,0)" }] },
      bar: {
        upColor: up, downColor: down, noChangeColor: up,
        upBorderColor: col(c.border, true), downBorderColor: col(c.border, false), noChangeBorderColor: col(c.border, true),
        upWickColor: col(c.wick, true), downWickColor: col(c.wick, false), noChangeWickColor: col(c.wick, true),
      },
      priceMark: {
        high: { show: false },
        low: { show: false },
        // TradingView's last-price tag: solid green / red with white text.
        last: {
          upColor: TV_UP,
          downColor: TV_DOWN,
          noChangeColor: TV_UP,
          // A short-dotted line across the chart at the current price, in the candle's colour.
          line: { show: true, style: "dashed" as never, dashedValue: [1, 3], size: 1 },
          text: { family: TV_FONT, size: compact ? 11 : 12, weight: 400, color: "#ffffff", paddingLeft: 4, paddingRight: 4, paddingTop: 3, paddingBottom: 3, borderRadius: 2 },
        },
      },
      tooltip: {
        // The page header shows the candle's open / high / low / close (as TradingView does), so the chart's own legend is off.
        showRule: "none",
        showType: "standard",
        text: { color: p.text, size: compact ? 10 : 12, family: font },
      },
    },
    indicator: {
      // No indicator values written on the chart (EMA 10 / 20 / 50 / 200 …); the header shows the candle's prices.
      tooltip: { showRule: "none", text: { color: p.text, size: compact ? 10 : 11, family: font }, showParams: false },
      lastValueMark: { show: false },
    },
    xAxis: { axisLine: { color: p.rule }, tickLine: { color: p.rule }, tickText: axisText },
    // Tight right edge (no extra space after the labels), TradingView's font and weight.
    // The candles' scale can be logarithmic (the L button); indicator panels are always linear.
    yAxis: { type: logScale ? "log" : "normal", axisLine: { color: p.rule }, tickLine: { show: false }, tickText: { ...priceText, marginStart: 10, marginEnd: 8 } },
    // KLineCharts paints this on its 7 px grab band; only a 2 px line in the middle shows, as on TradingView.
    separator: { color: p.rule, activeBackgroundColor: "transparent" },
    crosshair: {
      // TradingView's crosshair: a light grey dashed line.
      horizontal: { line: crossLine, text: { backgroundColor: theme === "dark" ? "#363b45" : "#3d4452", family: font, size: axisText.size, paddingLeft: 3, paddingRight: 3 } },
      vertical: { line: crossLine, text: { backgroundColor: theme === "dark" ? "#363b45" : "#3d4452", family: font } },
    },
    overlay: {
      point: { color: p.accent, borderColor: "rgba(41,98,255,0.35)", activeColor: p.accent, activeBorderColor: "rgba(41,98,255,0.35)" },
      line: { color: p.accent, size: 1.5 },
      rect: { color: "rgba(41,98,255,0.12)", borderColor: p.accent, borderSize: 1.5 },
      polygon: { color: "rgba(41,98,255,0.12)", borderColor: p.accent, borderSize: 1.5 },
      circle: { color: "rgba(41,98,255,0.12)", borderColor: p.accent, borderSize: 1.5 },
      text: { color: p.accent, family: font, size: 12, backgroundColor: "rgba(0,0,0,0)" },
      rectText: { color: "#ffffff", family: font, backgroundColor: p.accent, borderColor: p.accent },
    },
  } as DeepPartial<Styles>;
}
