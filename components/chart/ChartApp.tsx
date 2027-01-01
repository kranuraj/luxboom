"use client";

import { Bookmark, Copy, Download, Pause, Play, Scissors, StepForward, RotateCcw, Settings, ChartColumnBig, ChartColumnStacked, ChartLine, AlarmClockPlus, ArrowLeft, Camera, Maximize, Minimize, Redo2, Rewind, Check as CheckIcon, ChartCandlestick, ChevronDown, ChevronLeft, ChevronsRight, ChevronRight, Eye, EyeOff, Layers, Magnet, Moon, MoreHorizontal, PanelLeft, Pencil, RefreshCw, Settings2, Star, Undo2, Sun, Trash2, X } from "lucide-react";
import Link from "next/link";
import { PhoneNav } from "@/components/PhoneNav";
import { AllTools } from "./AllTools";
import { openRecorder } from "@/components/Recorder";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { applyTheme } from "@/lib/site-theme";
import { useSheet } from "@/lib/use-modal-focus";
import { ActionType, DomPosition, dispose, init, OverlayMode, type Chart, type KLineData, type OverlayCreate } from "klinecharts";
import { CopyGuard } from "@/components/CopyGuard";
import { backToPage, replaceUrl, useBackCloses } from "@/lib/back";
import { screenerHref } from "@/lib/kept";
import { loadDrawings, saveMerged } from "@/lib/chart/drawings";
import type { ChartPayload } from "@/lib/chart/payload";
import { isIntraday, type Timeframe } from "@/lib/chart/types";
import { BINANCE_INTERVAL, MARKET_NAMES, MARKET_PAIRS, MARKET_STREAM } from "@/lib/chart/market-pairs";
import { cache, sharedMe, readMeSnapshot, type Me } from "@/lib/client-data";
import { readList, saveList, type ChartList } from "@/lib/chart/list";
import { loadSearchLists } from "@/lib/chart/search-data";
import { addRecent, tabForList } from "@/lib/chart/search-data";
import { chartData, chartReplay, dvrsAverageFor, earningsFor, splitsFor, squeezeFor, tightFor, volumeToolFor } from "@/lib/ask";
import { cleanTightIn, TIGHT_IN, TIGHT_RANGE, TIGHT_SHOWN, TIGHT_SUMS, type TightInputs } from "@/lib/chart/tight-prefs";
import { useLiveOver } from "@/lib/live-prices";
import { liveCandle, liveTime, quoteOf } from "@/lib/live-shared";
import { setVolumeToolFetcher } from "./volumeTools";
import { reloadIfStale } from "@/lib/stale";
import { cachedChart, prefetchChart } from "@/lib/chart/chart-cache";

/** A failed chart request: reload onto the new version if this page is from before an update. */
const staleOrNull = (e: unknown) => {
  reloadIfStale(e);
  return null;
};
import { saveChartDefaultStyles } from "@/app/admin/actions";
import { chartUrl } from "@/lib/chart/url";
import { ColorPicker, SizePicker, WidthPicker } from "./ColorPicker";
import { ToolIcon, type CursorMode } from "./icons";
import { applySavedSettings, initSettingsSync, markSettingsChanged, markViewOpened, onViewChange, resetSettings, saveView } from "@/lib/chart/settings-sync";
import { cleanStyles, EMPTY_STYLES, fieldColor, STYLE_FIELDS, styledPalette, type LineStyles, type Panel, type StyleField } from "./lineStyles";
import type { DrawingRow, TreePane } from "./ObjectTree";
import { fullOrder, layerZ } from "./layers";
import { MarketsGroup, PanelIcon, PANELS, SidePanel, TabPanel, WatchPanel, type IndicatorSwitch, type PanelId } from "./SidePanel";
import { StockLogo } from "@/components/StockLogo";
import { matchBar, openSplitChannel, splitPaneId, type SplitMsg, type SplitOut } from "@/lib/chart/split";
import { AlarmClock, ArrowLeftRight, ArrowUp, Columns2, Save } from "lucide-react";
import type { AlertSeed } from "./Alerts";
import { listAlerts, listLog, markSeen, type Alert, type AlertLog, type Level } from "@/lib/alerts";
import { orderPanes, paneIds } from "./paneOrder";
import { setEquivolume } from "./equivolume";
import { IndicatorIcon } from "./IndicatorIcon";
import { toast } from "@/lib/toast";
import { CHART_RS_BENCHMARKS } from "@/lib/rs";
import { WatchStar } from "@/components/WatchStar";
import { loadBand } from "@/lib/price-band";
import { loadSurveillance, measures, type Surveillance } from "@/lib/surveillance";
import { StockSearch } from "./StockSearch";
import { lastList } from "@/lib/section";
import { preloadSearchLists } from "@/lib/chart/search-data";
import { StockWheel } from "./StockWheel";
import { clearTouchLog, startTouchLog, touchLogText } from "./touchLog";
import { attachFling, attachMousePan, attachPinch, attachTimeAxis, attachTouchPriceScale, hardenCanvases, MIN_PANE, touchCrosshair, unstickChart } from "./touchScale";
import { DEFAULT_BOOM, MARK_SHAPES, onTableRoom, tableRoom, drawMarkShape, registerLuxIndicators, TABLE_ROWS, type TableRow, type BoomOptions, type Extend, type WatermarkPos } from "./indicators";
import { AXIS_INK, chartStyles, cleanCandles, defaultCandles, palette, type CandleColors, TV_DOWN, TV_FONT, TV_UP, type ChartTheme } from "./palette";
import { boldEveryOtherPrice } from "./axisFont";
import { hasChip, measureBlock, MIN_WRAP, PAD_X, PAD_Y, fontOf, textBox, textLineHeight, WORDS, wordsAnchor, wordsLook } from "./words";
import { channelGap, channelHandles, dragChannel } from "./channel";
import { ALL_TOOLS, bboxOf, circleHandles, smoothPath, rectHandles, emojiCorners, emojiSizeFor, cleanStyle, defaultStyle, DRAG_TOOLS, readyTools, loadProOverlays, MAIN_TOOLS, MAX_PATH, overlayStyles, registerTextOverlay, textHandle, type DrawStyle, type SavedDrawing, type Tool, type ToolId } from "./tools";
import "./chart.css";
import { ThemeTagButton } from "@/components/ThemeTagButton";
import { loadThemeNames, type ThemeIndex } from "@/lib/theme-tags";
import dynamic from "next/dynamic";
import { AHEAD, addToBook, barOn, bookDate, changeBook, dayOf, readBook, snapshot as bookSnapshot, UNIT, type BookEntry, type BookTf } from "@/lib/model-book";
import type { BookForm } from "@/components/BookDialog";
import { BookMarked } from "lucide-react";

// Panels opened on demand load their code the first time they show, so the chart itself draws sooner.
const ThemePanel = dynamic(() => import("@/components/ThemePanel").then((m) => m.ThemePanel), { ssr: false });
const BookDialog = dynamic(() => import("@/components/BookDialog").then((m) => m.BookDialog), { ssr: false });
const EmojiPicker = dynamic(() => import("./EmojiPicker").then((m) => m.EmojiPicker), { ssr: false });
const ObjectTree = dynamic(() => import("./ObjectTree").then((m) => m.ObjectTree), { ssr: false });
const AlertDialog = dynamic(() => import("./Alerts").then((m) => m.AlertDialog), { ssr: false });
const AlertsPanel = dynamic(() => import("./Alerts").then((m) => m.AlertsPanel), { ssr: false });
const DrawingBar = dynamic(() => import("./DrawingBar").then((m) => m.DrawingBar), { ssr: false });

type Props = { payload: ChartPayload; demo: boolean; /** Joined after the calmer chart: fewer indicators to start with. */ newMember?: boolean; savedSettings?: Record<string, string> | null; /** The admin's default colours. */ defaultStyles?: unknown; /** Split view: this page is the bare side (?pane=). */ pane?: string };

const GROUP = "drawings";
/** Drawings show only on the chart: no price boxes on the right scale, no time boxes on the timeline. */
const NO_AXIS_MARKS = { needDefaultXAxisFigure: false, needDefaultYAxisFigure: false } as const;
const PANES = { rs: "lux_rs", dvrs: "lux_dvrs", rsi: "lux_rsi", vol: "lux_vol", sqz: "lux_sqz", tight: "lux_tight" };
/** The Object tree's defaults: the price panel's layers top to bottom (as they drew before), and the panels. */
const LAYER_DEFAULT = ["LUXAVWAP", "LUXTIGHT", "LUXCP", "LUXPAC", "LUXBOOM", "LUXSTAGE", "LUXAURA", "LUXCHAN", "candles"];
/** The panels with A (auto-fit) and L (logarithmic) on their scale: the name read out, and where L is kept. */
const SCALE_PANES = {
  candle_pane: { name: "price", log: "logScale" },
  [PANES.rs]: { name: "LuxRS", log: "logRs" },
  [PANES.dvrs]: { name: "DVRS", log: "logDvrs" },
  [PANES.vol]: { name: "LuxVol", log: "logVol" },
} as Record<string, { name: string; log: "logScale" | "logRs" | "logDvrs" | "logVol" }>;
const PANE_DEFAULT = ["candle_pane", PANES.rs, PANES.dvrs, PANES.rsi, PANES.sqz, PANES.tight, PANES.vol];
const LAYER_PANEL: Record<string, Panel> = { LUXAVWAP: "avwap", LUXCP: "cp", LUXPAC: "pac", LUXBOOM: "boom", LUXAURA: "aura", LUXCHAN: "chan", LUXSTAGE: "stage", LUXTIGHT: "tp" };
const PANE_PANEL: Record<string, Panel> = { [PANES.rs]: "rs", [PANES.dvrs]: "dvrs", [PANES.rsi]: "rsi", [PANES.sqz]: "sqz", [PANES.tight]: "tight", [PANES.vol]: "vol" };
const HEIGHTS_KEY = "lb_chart_heights";
const TOOL_ORDER_KEY = "lb_tool_order";
const FAV_KEY = "lb_fav_tools";
const FAV_POS_KEY = "lb_fav_pos";
const FAV_MAX = 8;
/** The tools kept in view in the left bar; the rest are one tap away under ••• there. */
const PIN_KEY = "lb_tool_pins";
const DEFAULT_PINS: ToolId[] = ["segment", "horizontalStraightLine", "rect", "lbText", "lbDateRange", "fibonacciLine"];
/** The ••• panel's groups. */
const TOOL_GROUPS: { name: string; ids: ToolId[] }[] = [
  { name: "Lines", ids: ["segment", "horizontalStraightLine", "horizontalRayLine", "parallelStraightLine", "lbPath", "lbCurve"] },
  { name: "Shapes and notes", ids: ["rect", "circle", "arrow", "lbBrush", "lbText", "lbEmoji"] },
  { name: "Measure and levels", ids: ["lbRange", "lbDateRange", "lbMove", "fibonacciLine", "lbAvwap", "lbFrvp", "lbAvp"] },
];
const CURSOR_KEY = "lb_cursor";
/** Drawings that show a box with resize handles while selected. */
const BOXED = new Set(["parallelStraightLine", "rect", "lbText", "lbEmoji", "lbBrush", "circle"]);
const TOOL_STYLES_KEY = "lb_tool_styles";
/** Computers and tablets: the menus that drop down over the chart (a click elsewhere closes them). */
const DROPDOWNS = new Set<string>(["indicators", "snap", "more", "kind", "tools", "cursor"]);
const CURSORS: [CursorMode, string][] = [
  ["cross", "Cross"],
  ["pointer", "Arrow"],
  ["demo", "Demonstration"],
];
function readLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeLocal(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // private mode: this visit only
  }
  markSettingsChanged();
}
/** The member's sidebar order: saved order first, then any tools added since. */
function readToolOrder(): ToolId[] {
  const all = MAIN_TOOLS.map((t) => t.id);
  try {
    const saved = JSON.parse(readLocal(TOOL_ORDER_KEY) ?? "[]") as unknown;
    const kept = Array.isArray(saved) ? saved.filter((id): id is ToolId => all.includes(id as ToolId)) : [];
    return [...new Set([...kept, ...all])];
  } catch {
    return all;
  }
}
/** The tools in the left bar. A member who had put the tools in their own order starts with their first six. */
function readToolPins(): ToolId[] {
  const all = MAIN_TOOLS.map((t) => t.id);
  try {
    const saved = JSON.parse(readLocal(PIN_KEY) ?? "null") as unknown;
    if (Array.isArray(saved)) return all.filter((id) => saved.includes(id));
  } catch {
    // unreadable: the usual six
  }
  const order = readToolOrder();
  return order.join() === all.join() ? DEFAULT_PINS : order.slice(0, DEFAULT_PINS.length);
}
/** The footer's timeframe wheel. */
/** Stocks: daily, weekly, monthly. Markets (live): minutes and hours too. */
const STOCK_TFS: Timeframe[] = ["D", "W", "M"];
const MARKET_TFS: Timeframe[] = ["1", "3", "5", "15", "60", "240", "D", "W", "M"];
const TF_SHORT: Record<Timeframe, string> = { "1": "1m", "3": "3m", "5": "5m", "15": "15m", "60": "1h", "240": "4h", D: "D", W: "W", M: "M" };
/** A split / bonus ratio as "new:old" shares: 2 → "2:1", 1.5 → "3:2", 0.1 (consolidation) → "1:10". */
function ratioText(r: number): string {
  for (let old = 1; old <= 20; old++) {
    const n = r * old;
    if (Math.abs(n - Math.round(n)) < 1e-6 && Math.round(n) > 0) return `${Math.round(n)}:${old}`;
  }
  return `${+r.toFixed(2)}:1`;
}
const TF_NAME: Record<Timeframe, string> = { "1": "1 minute", "3": "3 minutes", "5": "5 minutes", "15": "15 minutes", "60": "1 hour", "240": "4 hours", D: "Daily", W: "Weekly", M: "Monthly" };

/** Panel heights the member dragged to (per device). */
/** A saved panel height above this is a leftover of a full-screen panel (once saved by mistake): ignored. */
const maxSaved = () => Math.max(160, Math.round((typeof window === "undefined" ? 900 : window.innerHeight) * 0.7));
function readHeights(): Record<string, number> {
  try {
    const raw = JSON.parse(window.localStorage.getItem(HEIGHTS_KEY) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(Object.entries(raw).filter(([k, v]) => Object.values(PANES).includes(k) && typeof v === "number" && v >= MIN_PANE && v <= maxSaved())) as Record<string, number>;
  } catch {
    return {};
  }
}
function saveHeight(id: string, height: number) {
  if (height < MIN_PANE || height > maxSaved()) return;
  try {
    window.localStorage.setItem(HEIGHTS_KEY, JSON.stringify({ ...readHeights(), [id]: Math.round(height) })); markSettingsChanged();
  } catch {
    // Private mode: the size lasts for this visit.
  }
}
const REFRESH_MS = 30 * 60 * 1000;
const DAY = 86_400_000;

type Panels = { boom: boolean; pac: boolean; cp: boolean; avwap: boolean; rs: boolean; dvrs: boolean; rsi: boolean; vol: boolean; sqz: boolean; chan: boolean; aura: boolean; stage: boolean; tp: boolean; tight: boolean };
type Prefs = { boom: BoomOptions; panels: Panels; styles: LineStyles; logScale?: boolean; logRs?: boolean; logDvrs?: boolean; logVol?: boolean; /** Indicators starred to sit in the right strip. */ stars?: Panel[]; /** Panels top to bottom, as the member arranged them. */ paneOrder?: string[]; /** The price panel's layers top to bottom ("candles" for the candles). */ layers?: string[]; /** The index LuxRS compares against (Nifty 500 when unset). */ rsBench?: string; /** TTM Squeeze inputs. */ sqzIn?: SqzInputs; /** Tight pivots inputs. */ tightIn?: TightInputs; /** Own candle colours (used while LuxBoom is off). */ candles?: CandleColors; /** Earnings markers (on unless switched off). */ earnings?: boolean; /** Split / bonus markers (on unless switched off). */ splits?: boolean };
/** TTM Squeeze inputs, as in the script (the sums run on the server: app/chart/actions.ts squeezeFor). */
type SqzInputs = { length: number; bb: number; kc1: number; kc2: number; kc3: number; alertStart: boolean; alertFire: boolean };
const SQZ_DEFAULTS: SqzInputs = { length: 20, bb: 2, kc1: 1, kc2: 1.5, kc3: 2, alertStart: true, alertFire: true };
const DEFAULT_PREFS: Prefs = { boom: DEFAULT_BOOM, panels: { boom: true, pac: false, cp: false, avwap: false, rs: true, dvrs: false, rsi: false, vol: true, sqz: false, chan: true, aura: false, stage: false, tp: false, tight: false }, styles: EMPTY_STYLES };
/** Members who joined from 26 Dec 2026 start with a calmer chart; everyone before keeps DEFAULT_PREFS. */
const NEW_MEMBER_PREFS: Prefs = { ...DEFAULT_PREFS, panels: { ...DEFAULT_PREFS.panels, chan: false } };
/** What a member who never changed the chart sees (set as the chart opens, from the server's answer). */
const startWith = { prefs: DEFAULT_PREFS };
const PANEL_NAMES: Record<Panel, string> = { boom: "LuxBoom", pac: "Price action", cp: "Candle patterns", avwap: "Anchored VWAP", rs: "LuxRS", dvrs: "DVRS", rsi: "RSI", vol: "LuxVol", sqz: "TTM Squeeze", chan: "Deviation channel", aura: "LuxSuper", stage: "Stage analysis", tp: "Tight pivots", tight: "Tightness" };
const IND_NOTES: Record<Panel, string> = {
  boom: "Trend, signals and breakouts",
  pac: "Structure and key levels",
  cp: "Named candle patterns",
  avwap: "Average price from an anchor",
  rs: "Strength vs the index",
  dvrs: "RS line with new highs and rating",
  rsi: "Momentum, 14 bars",
  vol: "Volume and its average",
  sqz: "Bands squeeze and momentum",
  chan: "Trend channel with deviation bands",
  aura: "Soft trend channel",
  stage: "Weinstein's four stages, weekly",
  tp: "Lines above quiet areas",
  tight: "How quiet the price is, 0 to 100",
};
const PANEL_TITLES: Record<Panel, string> = { boom: "LuxBoom V5.02", pac: "Price action", cp: "Candle patterns", avwap: "Anchored VWAP", rs: "LuxRS V05.02", dvrs: "DVRS", rsi: "RSI 14", vol: "LuxVol V03", sqz: "TTM Squeeze", chan: "Deviation channel", aura: "LuxSuper", stage: "Stage analysis", tp: "Tight pivots", tight: "Tightness" };
function cleanSqzIn(raw: unknown): SqzInputs | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Partial<SqzInputs>;
  const n = (v: unknown, d: number, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  return {
    length: Math.round(n(r.length, SQZ_DEFAULTS.length, 2, 200)),
    bb: n(r.bb, SQZ_DEFAULTS.bb, 0.1, 10),
    kc1: n(r.kc1, SQZ_DEFAULTS.kc1, 0.1, 10),
    kc2: n(r.kc2, SQZ_DEFAULTS.kc2, 0.1, 10),
    kc3: n(r.kc3, SQZ_DEFAULTS.kc3, 0.1, 10),
    alertStart: r.alertStart !== false,
    alertFire: r.alertFire !== false,
  };
}
function Choice<T extends string | number>({ label, options, value, onPick }: { label: string; options: [T, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <div className="sd-row cs-row">
      <span className="sd-label">{label}</span>
      <div className="cs-seg" role="radiogroup" aria-label={label}>
        {options.map(([v, name]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onPick(v)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Tight pivots' inputs; the Tightness panel has only the two that shape its reading. */
function TightSettings({ lines, value, onChange }: { lines: boolean; value: TightInputs; onChange: (v: TightInputs | undefined) => void }) {
  const set = (v: Partial<TightInputs>) => onChange(cleanTightIn({ ...value, ...v }));
  const number = (k: keyof typeof TIGHT_RANGE, label: string) => (
    <label className="sd-row cs-row">
      <span className="sd-label">{label}</span>
      <input
        className="sd-num"
        type="number"
        inputMode="decimal"
        min={TIGHT_RANGE[k][0]}
        max={TIGHT_RANGE[k][1]}
        step={TIGHT_RANGE[k][2]}
        key={value[k]}
        defaultValue={value[k]}
        onBlur={(e) => {
          const v = Number(e.target.value);
          if (e.target.value !== "" && Number.isFinite(v)) set({ [k]: v });
          e.target.value = String(cleanTightIn({ ...value, [k]: e.target.value === "" ? value[k] : v })![k]);
        }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
    </label>
  );
  return (
    <>
      {lines && (
        <section className="sd-group">
          <h3>Lines</h3>
          <Choice label="Show the last" options={TIGHT_SHOWN.map((v) => [v, v ? String(v) : "All"])} value={value.show} onPick={(show) => set({ show })} />
          <Choice label="Style" options={[["solid", "Solid"], ["dashed", "Dashed"], ["dotted", "Dotted"]]} value={value.dash} onPick={(dash) => set({ dash })} />
          <label className="sd-row sd-check">
            <input type="checkbox" checked={value.price} onChange={() => set({ price: !value.price })} />
            Show the price
          </label>
          <Choice label="A line ends by" options={[["adr", "ADR"], ["pct", "%"]]} value={value.end} onPick={(end) => set({ end })} />
          {value.end === "adr" ? number("adr", "Close past it by (× ADR)") : number("pct", "Close past it by (%)")}
          {number("merge", "Join lines within (%)")}
        </section>
      )}
      <section className="sd-group">
        <h3>What counts as tight</h3>
        {number("level", "Tightness at or below")}
        {number("look", "Compared with the last (bars)")}
        <p className="sd-note">
          Tightness is 0 when the last few candles cover the least ground of late, and 100 when they cover the most.
          {lines && " When it turns tight, a line is drawn at the top of that area and stays until the price has clearly left it. ADR is the stock's average daily range."} It shows where the price is quiet, not whether it will rise: look at the trend and the whole setup too.
        </p>
        <button type="button" className="sd-reset" onClick={() => onChange(undefined)}>
          Reset inputs
        </button>
      </section>
    </>
  );
}

/** A panel's style fields, grouped in order. */
function groupsOf(p: Panel): [string, StyleField[]][] {
  const out: [string, StyleField[]][] = [];
  for (const f of STYLE_FIELDS[p]) {
    const g = out.find(([name]) => name === f.group);
    if (g) g[1].push(f);
    else out.push([f.group, [f]]);
  }
  return out;
}
const PREFS_KEY = "lb_chart_prefs";
// Chart type, as in TradingView's chart-type menu.
type Kind = "candles" | "bars" | "volume" | "ha" | "line";
const KINDS: [Kind, string][] = [["candles", "Candles"], ["bars", "Bars"], ["volume", "Volume candles"], ["ha", "Heikin Ashi"], ["line", "Line"]];
const KIND_KEY = "lb_chart_kind";
function readKind(): Kind {
  try {
    const k = window.localStorage.getItem(KIND_KEY);
    if (k === "candles" || k === "bars" || k === "volume" || k === "ha" || k === "line") return k;
  } catch {
    // Private mode: plain candles.
  }
  return "candles";
}
/** Heikin Ashi candles: averaged bars that smooth out the noise (same formula as TradingView). */
function heikinAshi(o: number[], h: number[], l: number[], c: number[]) {
  const ho: number[] = [], hc: number[] = [], hh: number[] = [], hl: number[] = [];
  for (let i = 0; i < c.length; i++) {
    hc[i] = (o[i] + h[i] + l[i] + c[i]) / 4;
    ho[i] = i === 0 ? (o[i] + c[i]) / 2 : (ho[i - 1] + hc[i - 1]) / 2;
    hh[i] = Math.max(h[i], ho[i], hc[i]);
    hl[i] = Math.min(l[i], ho[i], hc[i]);
  }
  return { ho, hh, hl, hc };
}

function readPrefs(): Prefs {
  try {
    const raw = JSON.parse(window.localStorage.getItem(PREFS_KEY) ?? "null") as Partial<Prefs> | null;
    if (!raw) return startWith.prefs;
    return { boom: { ...DEFAULT_BOOM, ...raw.boom, tableRows: { ...DEFAULT_BOOM.tableRows, ...raw.boom?.tableRows } }, panels: { ...DEFAULT_PREFS.panels, ...(raw.boom && (raw.boom as { pac?: boolean }).pac ? { pac: true } : {}), ...(raw.panels && raw.panels.chan === undefined ? { chan: raw.boom?.channel !== false && raw.panels.boom !== false } : {}), ...raw.panels }, styles: cleanStyles(raw.styles), logScale: raw.logScale === true, logRs: raw.logRs === true, logDvrs: raw.logDvrs === true, logVol: raw.logVol === true, stars: Array.isArray(raw.stars) ? raw.stars.filter((k): k is Panel => k in PANEL_NAMES) : [], paneOrder: Array.isArray(raw.paneOrder) ? raw.paneOrder.filter((k): k is string => typeof k === "string").slice(0, 8) : undefined, layers: Array.isArray(raw.layers) ? raw.layers.filter((k): k is string => typeof k === "string").slice(0, 12) : undefined, sqzIn: cleanSqzIn(raw.sqzIn), tightIn: cleanTightIn(raw.tightIn), candles: cleanCandles(raw.candles), earnings: raw.earnings === false ? false : undefined, splits: raw.splits === false ? false : undefined, rsBench: typeof raw.rsBench === "string" ? raw.rsBench : undefined };
  } catch {
    return startWith.prefs;
  }
}

/** The site's theme as the page shows it right now (light, dark, or the device's setting). */
function resolvedTheme(): ChartTheme {
  const t = document.documentElement.dataset.theme;
  if (t === "dark") return "dark";
  if (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches) return "dark";
  return "light";
}

/** Decimal places for prices: 2 for stocks; Markets by size (EUR/USDT at 1.0985 needs 4). Set per payload. */
const decimals = { n: 2 };
const decimalsFor = (market: boolean, last: number) => (!market || !Number.isFinite(last) ? 2 : last < 1 ? 5 : last < 10 ? 4 : 2);
const price = (v: number) => v.toLocaleString("en-IN", { minimumFractionDigits: decimals.n, maximumFractionDigits: decimals.n });
// Date labels: the chart asks for thousands while laying out its time axis, so the formatters are made
// once (building one per call took about a second on phones) and each label is remembered.
const IST = "Asia/Kolkata";
const F_DATE_Y = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const F_DATE = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const F_DATE_IST = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: IST });
const F_TIME_IST = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: IST });
function memo(f: Intl.DateTimeFormat) {
  const seen = new Map<number, string>();
  return (t: number) => {
    let v = seen.get(t);
    if (v === undefined) {
      v = f.format(t);
      if (seen.size > 20_000) seen.clear();
      seen.set(t, v);
    }
    return v;
  };
}
const dateY = memo(F_DATE_Y);
const dateNoY = memo(F_DATE);
const dateIst = memo(F_DATE_IST);
const fmtDate = (t: number, withYear = true) => (withYear ? dateY(t) : dateNoY(t));
/** Intraday candles (Markets): the time in IST too. Read by the chart's date formatter, set per payload. */
const intradayNow = { on: false };
const fmtTime = memo(F_TIME_IST);
const fmtWhen = (t: number) => (intradayNow.on ? `${dateIst(t)}, ${fmtTime(t)} IST` : fmtDate(t));
/** The time axis: intraday shows times, with the date where a new day starts (IST). */
const fmtAxis = (t: number) => {
  if (!intradayNow.on) return fmtDate(t, false);
  const hm = fmtTime(t);
  return hm === "00:00" ? dateIst(t) : hm;
};

/**
 * Markets: live prices seen in this browser laid over the server's candles (its answer can be up to a
 * minute old). A candle the server doesn't have yet is added at the end, with no indicator values.
 */
function overlayLive(p: ChartPayload, live: Map<number, [number, number, number, number, number]>): ChartPayload {
  const c = { ...p.candles, time: [...p.candles.time], open: [...p.candles.open], high: [...p.candles.high], low: [...p.candles.low], close: [...p.candles.close], volume: [...p.candles.volume] };
  const n0 = c.time.length;
  for (const [t, [o, h, l, cl, v]] of [...live.entries()].sort((a, b) => a[0] - b[0])) {
    const i = c.time.indexOf(t);
    if (i >= 0) [c.open[i], c.high[i], c.low[i], c.close[i], c.volume[i]] = [o, h, l, cl, v];
    else if (t > c.time[c.time.length - 1]) {
      c.time.push(t);
      c.open.push(o);
      c.high.push(h);
      c.low.push(l);
      c.close.push(cl);
      c.volume.push(v);
    }
  }
  if (c.time.length === n0) return { ...p, candles: c };
  // Every per-candle series gets an empty value for the added candles.
  const extra = c.time.length - n0;
  const pad = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.length === n0 && x.every((v) => v === null || typeof v === "number" || typeof v === "string") ? [...x, ...Array(extra).fill(typeof x[0] === "string" ? "" : null)] : x.map(pad);
    if (typeof x === "string") return x.length === n0 ? x + " ".repeat(extra) : x;
    if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, pad(v)]));
    return x;
  };
  const { candles: _c, ...rest } = p;
  return { ...(pad(rest) as Omit<ChartPayload, "candles">), candles: c };
}

export function ChartApp({ payload: fromPage, demo, savedSettings, defaultStyles, pane, newMember = false }: Props) {
  // The member's settings from their account go into this browser before anything reads them.
  useState(() => {
    if (typeof window === "undefined") return null;
    startWith.prefs = newMember ? NEW_MEMBER_PREFS : DEFAULT_PREFS;
    initSettingsSync(demo);
    // The second chart of a split view uses this browser's settings as they are now (the page's own,
    // saved or not): re-applying the saved view would undo the member's unsaved changes on both sides.
    if (splitPaneId()) return null;
    if (savedSettings) applySavedSettings(savedSettings);
    markViewOpened();
    return null;
  });
  // "Save view": lit when something changed since the view was saved or opened.
  const [viewDirty, setViewDirty] = useState(false);
  const [viewSaving, setViewSaving] = useState(false);
  useEffect(() => onViewChange(setViewDirty), []);
  const doSaveView = async () => {
    setViewSaving(true);
    const ok = await saveView().catch(() => false);
    setViewSaving(false);
    if (!ok) toast("The view couldn't be saved. Try again in a moment.", { tone: "error" });
  };
  // The stock on screen: from the page, then swapped in place when switching stock or timeframe.
  const [payload, setPayload] = useState(fromPage);
  // The page's data replaces the chart's only when it is for the stock and timeframe in the address
  // bar. After an in-place switch Next.js still knows the page as the stock it first opened, and it
  // re-renders that one now and then (say, when a request refreshes the sign-in cookie): taking those
  // would jump back to the first stock, or back to 1D.
  useEffect(() => {
    const m = /^\/chart\/([^/]+)\/([^/?#]+)/.exec(window.location.pathname);
    const tfHere = (new URLSearchParams(window.location.search).get("tf") ?? "D").toUpperCase();
    const here = m ? `${m[1].toUpperCase()}:${decodeURIComponent(m[2]).toUpperCase()}:${tfHere === "W" || tfHere === "M" ? tfHere : "D"}` : null;
    if (here && here !== `${fromPage.exchange}:${fromPage.symbol}:${fromPage.tf}`) return;
    if (replayFull.current) return; // a replay is showing its own bars
    setPayload(fromPage);
  }, [fromPage]);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // The screener, loaded ahead in the background: the back button then opens it at once.
  useEffect(() => {
    const t = window.setTimeout(() => router.prefetch("/"), 1500);
    return () => window.clearTimeout(t);
  }, [router]);
  const boxRef = useRef<HTMLDivElement>(null);
  /** Markets: time left in the forming candle, under the price tag. */
  const countRef = useRef<HTMLSpanElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const logRef = useRef(false);
  const payloadRef = useRef(payload);
  /** Bar replay: the whole chart while a replay shows only the bars up to the replayed one. */
  const replayFull = useRef<ChartPayload | null>(null);
  const ids = useRef(new Set<string>());
  // Split view (weekly | daily): this chart's side, and the channel to the other side.
  // Known from the address on the server too, so the other side never shows its own header, tool rail
  // or Back button while it loads (Back there would open the screener inside half the page).
  const [paneId, setPaneId] = useState<string | null>(pane && /^[a-z0-9]{4,20}$/i.test(pane) ? pane : null);
  useEffect(() => setPaneId(splitPaneId()), []);
  const paneIdRef = useRef(paneId);
  paneIdRef.current = paneId;
  /** The bare side: whether it is the one last clicked (only that one shows the favourite tools bar). */
  const [paneActive, setPaneActive] = useState(false);
  /** Back: the screener tab the member came from (remembered by the screener), else Today. */
  const [backHref, setBackHref] = useState("/");
  // Before the page is painted: a quick tap must already have the right address.
  useLayoutEffect(() => {
    const t = readLocal("lb_screener_tab");
    setBackHref(screenerHref());
    setTodayHref(screenerHref("today"));
    setThemesHref(screenerHref("themes"));
    setMenuHref(screenerHref(t, "menu=1"));
    setSetupHref(screenerHref(lastList()));
  }, []);
  /** Phones' bottom bar: Stocks returns to the list last open. */
  const [setupHref, setSetupHref] = useState("/?tab=breakout");
  const [todayHref, setTodayHref] = useState("/");
  const [themesHref, setThemesHref] = useState("/?tab=themes");
  const [menuHref, setMenuHref] = useState("/?menu=1");
  const splitCh = useRef<BroadcastChannel | null>(null);
  const pickToolRef = useRef<(id: ToolId | null) => void>(() => undefined);
  const selfId = useRef(Math.random().toString(36).slice(2));
  // This page's own split (desktop): on / off and which side the other timeframe sits, remembered.
  const [split, setSplit] = useState(false);
  const [otherLeft, setOtherLeft] = useState(false);
  const [splitId] = useState(() => Math.random().toString(36).slice(2, 12));
  useEffect(() => {
    if (splitPaneId() || !window.matchMedia("(min-width: 900px)").matches) return;
    setSplit(readLocal("lb_chart_split") === "on");
    setOtherLeft(readLocal("lb_chart_split_side") === "left");
  }, []);
  /** The split's other chart: any timeframe the member picks (remembered apart for stocks and crypto);
   *  until then weekly beside daily, daily beside weekly or monthly. */
  const splitTfKey = `lb_chart_split_tf_${payload.exchange === "MKT" ? "m" : "s"}`;
  const [otherTfPick, setOtherTfPick] = useState<{ key: string; tf: Timeframe | null } | null>(null);
  useEffect(() => {
    const v = readLocal(splitTfKey) as Timeframe | null;
    setOtherTfPick({ key: splitTfKey, tf: v && (payload.exchange === "MKT" ? MARKET_TFS : STOCK_TFS).includes(v) ? v : null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splitTfKey]);
  // A pick for the other kind (crypto vs stock) never applies, even for the one render before it is read:
  // stocks have no minutes. Defaults: weekly beside daily (daily beside weekly / monthly); 5 minutes
  // beside 1 minute for crypto (1 minute beside anything else).
  const otherTf: Timeframe =
    (otherTfPick?.key === splitTfKey ? otherTfPick.tf : null) ??
    (payload.exchange === "MKT" ? (payload.tf === "1" ? "5" : "1") : payload.tf === "D" ? "W" : "D");
  /** Which side of the split the top timeframe buttons change: the one last clicked. */
  const [activeSide, setActiveSide] = useState<"main" | "other">("main");
  const activeSideRef = useRef(activeSide);
  activeSideRef.current = activeSide;
  // The bare side learns whether it is the active one (it then shows the favourite tools bar).
  useEffect(() => {
    if (split && !paneId) post({ t: "active", on: activeSide === "other" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSide, split, paneId]);
  /** The stock the other chart opened on (it then follows the stock messages, without reloading). */
  // Crypto ⇄ stock reloads it (other timeframes), so it then starts on the stock now on the page:
  // the old symbol on the new exchange has no chart and only showed its name.
  const splitStart = useRef({ key: splitTfKey, sym: payload.symbol });
  if (!split || splitStart.current.key !== splitTfKey) splitStart.current = { key: splitTfKey, sym: payload.symbol };
  /** The channel this chart talks on: as the bare side, or as the page with its split on. */
  // The other side starts loading when the split button is hovered, so it is usually ready by the click.
  const [splitWarm, setSplitWarm] = useState(false);
  const [otherReady, setOtherReady] = useState(false);
  const chanId = paneId ?? (split || splitWarm ? splitId : null);
  const post = (m: SplitOut) => splitCh.current?.postMessage({ ...m, from: selfId.current });
  const pendingId = useRef<string | null>(null);
  const saveTimer = useRef<number | null>(null);
  const loaded = useRef(false);
  /** The saved copy this stock's chart last showed (a new object per stock), to merge other devices' changes. */
  const base = useRef<{ list: SavedDrawing[] }>({ list: [] });
  /** Saves go one after another; `saving` counts those on their way, `unsaved` marks one that failed. */
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const saving = useRef(0);
  const unsaved = useRef(false);
  const savePending = () => saveTimer.current !== null || saving.current > 0 || unsaved.current;
  /** Something is being drawn, picked or typed: the drawings aren't swapped under it. */
  const busyRef = useRef(false);
  const proRef = useRef(false);
  /** Saved drawings not on the chart (their tool failed to load); kept when saving. */
  const unplaced = useRef<SavedDrawing[]>([]);

  const [theme, setTheme] = useState<ChartTheme>("light");
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const [compact, setCompact] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(newMember ? NEW_MEMBER_PREFS : DEFAULT_PREFS);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const [kind, setKind] = useState<Kind>("candles");
  const [tool, setTool] = useState<ToolId | null>(null);
  const [magnet, setMagnet] = useState(false);
  useEffect(() => {
    magnetRef.current = magnet;
  }, [magnet]);
  const [hidden, setHidden] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  // One panel full screen (double-tap / double-click inside it), and the sizes to go back to.
  const maxRef = useRef<{ id: string; heights: Record<string, number> } | null>(null);
  const restorePanes = () => {
    const chart = chartRef.current;
    const m = maxRef.current;
    maxRef.current = null;
    if (!chart || !m) return;
    // Straight to the panes, then one layout pass: setPaneOptions re-lays out the whole chart once
    // per panel, which made going back from full screen visibly slow.
    type Pane = { setOptions(o: { minHeight: number }): void; setBounding(b: { height: number }): void };
    const c = chart as Chart & { getDrawPaneById(id: string): Pane | null; adjustPaneViewport(h: boolean, w: boolean, u: boolean, y: boolean, f?: boolean): void };
    c.getDrawPaneById("candle_pane")?.setOptions({ minHeight: 30 });
    for (const [id, h] of Object.entries(m.heights)) {
      const pane = c.getDrawPaneById(id);
      if (!pane) continue;
      pane.setOptions({ minHeight: 60 });
      pane.setBounding({ height: Math.max(60, h) });
    }
    chart.setStyles({ separator: { color: palette(themeRef.current).rule } });
    c.adjustPaneViewport(true, true, true, true, true);
    // Panels that were hidden come back drawn afresh (never frozen as they were left).
    requestAnimationFrame(() => unstickChart(chart));
  };
  const toggleMaxRef = useRef<(id: string) => void>(() => {});
  toggleMaxRef.current = (id: string) => {
    const chart = chartRef.current;
    if (!chart) return;
    if (maxRef.current) {
      restorePanes();
      return;
    }
    const subs = Object.values(PANES).filter((p) => chart.getSize(p));
    if (!subs.length) return;
    const heights = Object.fromEntries(subs.map((p) => [p, chart.getSize(p)!.height]));
    const total = (chart.getSize("candle_pane")?.height ?? 0) + Object.values(heights).reduce((a, b) => a + b, 0);
    maxRef.current = { id, heights };
    // The other panels are hidden completely (no height at all), as on TradingView.
    const c = chart as Chart & { getDrawPaneById(id: string): { setBounding(b: { height: number }): void } | null; adjustPaneViewport(h: boolean, w: boolean, u: boolean, y: boolean, f?: boolean): void };
    for (const p of subs) {
      if (p === id) continue;
      chart.setPaneOptions({ id: p, minHeight: 0 });
      // 1 px, never 0: a panel with no height can make the chart stop redrawing it for good.
      c.getDrawPaneById(p)?.setBounding({ height: 1 });
    }
    if (id !== "candle_pane") {
      chart.setPaneOptions({ id: "candle_pane", minHeight: 0 });
      c.getDrawPaneById(id)?.setBounding({ height: total - subs.length }); // the candles keep 1 px too
    }
    // The hidden panels' borders would stack into one thick line: none while full screen.
    chart.setStyles({ separator: { color: "transparent" } });
    c.adjustPaneViewport(true, true, true, true, true);
    requestAnimationFrame(() => unstickChart(chart));
  };
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selected;
  // A loader over the chart while the page settles after opening (on phones the first second or two is
  // busy drawing): it lifts once the screen keeps up again, so the chart is usable as soon as it shows.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    let last = performance.now();
    let smooth = 0;
    let raf = 0;
    const started = last;
    const tick = (t: number) => {
      // Ten frames in a row each under 50 ms apart: nothing heavy is running any more.
      smooth = t - last < 50 ? smooth + 1 : 0;
      last = t;
      if ((smooth >= 10 && t - started > 300) || t - started > 6000) setSettled(true);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const [menu, setMenu] = useState<"indicators" | "more" | "draw" | "dockMore" | "list" | "tf" | "pick" | "kind" | "watch" | "snap" | "tab" | "tree" | "alerts" | "tools" | "cursor" | "flags" | null>(null);
  /** Sheets opened from the phone ⋯ menu look like the menu itself (a full-width bottom sheet). */
  const mmSheet = menu === "watch" || menu === "tab" || menu === "tree" || menu === "alerts" || (menu === "indicators" && compact);
  /** Phones: which of the screener's lists the list sheet shows. */
  const [phoneTab, setPhoneTab] = useState<Exclude<PanelId, "watch" | "tree" | "alerts">>("gdb");
  const [list, setList] = useState<ChartList | null>(null);
  const [textEdit, setTextEdit] = useState<{ id: string; value: string; fresh: boolean; original?: string } | null>(null);
  /** Where the in-place text editor sits (over the text's point) and how it looks. */
  const [textAt, setTextAt] = useState<{ x: number; y: number; style: DrawStyle; /** Words on a drawing: which part of them sits at x, y, and how wide they may run. */ on?: { ax: number; ay: number; max: number } } | null>(null);
  const editPad = textAt && hasChip(textAt.style) ? { x: PAD_X, y: PAD_Y } : { x: 2, y: 2 };
  const textRef = useRef<HTMLTextAreaElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  /** The selected drawing's tool, look and lock, for the floating style bar. */
  const [selInfo, setSelInfo] = useState<{ tool: ToolId; style: DrawStyle; locked: boolean; words?: boolean } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [styleOf, setStyleOf] = useState<Panel | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [moreAt, setMoreAt] = useState<{ left: number; top: number } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [toolOrder, setToolOrder] = useState<ToolId[]>(MAIN_TOOLS.map((t) => t.id));
  const [pins, setPins] = useState<ToolId[]>(DEFAULT_PINS);
  // Favourites bar: up to eight tools in a small bar that can be dragged anywhere over the chart.
  const [favs, setFavs] = useState<ToolId[]>([]);
  /** Phones: the drawing sheet search. */
  const [toolQuery, setToolQuery] = useState("");
  /** Where the bar sits, as a share of the chart area (so it stays put when the window resizes). */
  const [favPos, setFavPos] = useState({ x: 0.08, y: 0.04 });
  const [toolMenu, setToolMenu] = useState<{ id: ToolId; x: number; y: number } | null>(null);
  const [cursorMode, setCursorMode] = useState<CursorMode>("cross");
  useEffect(() => {
    setToolOrder(readToolOrder());
    setPins(readToolPins());
    try {
      const f = JSON.parse(readLocal(FAV_KEY) ?? "[]");
      if (Array.isArray(f)) setFavs(f.filter((id): id is ToolId => ALL_TOOLS.some((t) => t.id === id)).slice(0, FAV_MAX));
      const pos = JSON.parse(readLocal(FAV_POS_KEY) ?? "null");
      if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) setFavPos({ x: pos.x, y: pos.y });
    } catch {
      // bad saved value: start empty
    }
    const c = readLocal(CURSOR_KEY);
    // Demonstration is switched on by hand each time, never restored.
    if (c === "cross" || c === "pointer") setCursorMode(c);
  }, []);
  /** Each panel's price scale (for its A / L buttons) and whether it is auto-fitting. */
  const [scales, setScales] = useState<{ id: string; left: number; top: number; width: number; auto: boolean }[]>([]);
  const [awayFromLatest, setAwayFromLatest] = useState(false);
  /** The panel whose price scale is hovered (or was just tapped): only it shows its A / L buttons. */
  const [activeScale, setActiveScale] = useState<string | null>(null);
  // ↑ at the left of every panel but the top one (shown on hover), to move it up one place.
  const [movers, setMovers] = useState<{ id: string; left: number; top: number }[]>([]);
  const [hoverPane, setHoverPane] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error" | "loaderror">("idle");
  const [proReady, setProReady] = useState(false);
  const [me, setMe] = useState<Me | undefined>(cache.me);
  // The record button and the bottom bar's Themes item: known from the saved sign-in before the account loads, so the bar doesn't jump.
  const [adminHint, setAdminHint] = useState(Boolean(cache.me?.isAdmin));
  const [themesHint, setThemesHint] = useState(Boolean(cache.me?.isAdmin || cache.me?.themesVisible));
  useLayoutEffect(() => {
    const last = readMeSnapshot();
    if (last?.isAdmin) setAdminHint(true);
    if (last?.isAdmin || last?.themesVisible) setThemesHint(true);
  }, []);

  const { candles, exchange, symbol, tf } = payload;
  /** Markets (Bitcoin, gold): live from Binance, minutes and hours, nothing stored. */
  const market = exchange === "MKT";
  const tfs = market ? MARKET_TFS : STOCK_TFS;
  /** The stock lists beside a Bitcoin or gold chart: NSE's (Markets have no GD / RT / RS lists). */
  const listExchange = market ? "NSE" : exchange;
  /** The phone's timeframe wheel: 1D / 1W / 1M for stocks, 15m / 1h… for Markets. */
  const tfWheel = (v: Timeframe) => (market ? TF_SHORT[v] : `1${v}`);
  intradayNow.on = isIntraday(tf);
  decimals.n = decimalsFor(market, candles.close[candles.close.length - 1]);
  const last = candles.close.length - 1;
  // The candle under the crosshair (pressing or hovering), shown in the header as TradingView does.
  const [hover, setHover] = useState<{ k: KLineData; prev: number | null } | null>(null);
  // The circuit chip beside the price: NSE stocks with a price band (not F&O).
  const [band, setBand] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    setBand(null);
    loadBand(demo, exchange, symbol).then((b) => live && setBand(b), () => {});
    return () => {
      live = false;
    };
  }, [demo, exchange, symbol]);
  // Surveillance badge beside it (ESM, ASM, GSM, trade-to-trade): tap for what it means.
  const [watched, setWatched] = useState<Surveillance | null>(null);
  useEffect(() => {
    let live = true;
    setWatched(null);
    loadSurveillance(demo, exchange, symbol).then((w) => live && setWatched(w), () => {});
    return () => {
      live = false;
    };
  }, [demo, exchange, symbol]);
  /** Markets: bumps on each live price, so the price and change at the top follow the forming candle. */
  const [, setLiveTick] = useState(0);
  useEffect(() => setHover(null), [payload]);
  // The screener's chart button reopens the chart last viewed.
  useEffect(() => {
    try {
      window.localStorage.setItem("lb_last_chart", JSON.stringify({ exchange: payload.exchange, symbol: payload.symbol }));
    } catch {
      // Private mode: the chart button opens the tab's first stock instead.
    }
  }, [payload.exchange, payload.symbol]);
  const change = last > 0 ? ((candles.close[last] - candles.close[last - 1]) / candles.close[last - 1]) * 100 : 0;

  // ── Who is looking (copy protection for members) and their saved preferences ──
  useEffect(() => {
    sharedMe(demo).then(setMe, () => {});
  }, [demo]);

  // Before the first paint, so the Object tree and the panels never show the usual order for a moment first.
  useLayoutEffect(() => {
    const saved = readPrefs();
    setPrefs(saved);
    setKind(readKind());
    setTheme(resolvedTheme());
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onTheme = () => setTheme(resolvedTheme());
    const obs = new MutationObserver(onTheme);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    mq.addEventListener("change", onTheme);
    const narrow = window.matchMedia("(max-width: 720px)");
    // The other side of a split view is only half a desktop page: never the phone layout.
    const onSize = () => setCompact(narrow.matches && !splitPaneId());
    onSize();
    narrow.addEventListener("change", onSize);
    // Split view: indicators, styles and chart type changed on one side show on the other straight away.
    const onStore = (e: StorageEvent) => {
      if (e.key === PREFS_KEY) setPrefs(readPrefs());
      else if (e.key === KIND_KEY) setKind(readKind());
    };
    window.addEventListener("storage", onStore);
    return () => {
      window.removeEventListener("storage", onStore);
      obs.disconnect();
      mq.removeEventListener("change", onTheme);
      narrow.removeEventListener("change", onSize);
    };
  }, []);

  const styleSheet = useRef<HTMLElement>(null);
  const styleClose = useRef<HTMLButtonElement>(null);
  const settingsSheet = useRef<HTMLElement>(null);
  useSheet(Boolean(styleOf), styleSheet, () => setStyleOf(null), styleClose);
  useSheet(settingsOpen, settingsSheet, () => setSettingsOpen(false));

  const openStyles = (p: Panel) => {
    setMenu(null);
    setStyleOf(p);
  };
  const setStyle = (id: string, change: { color?: string; width?: number }) => {
    const st = prefs.styles;
    changePrefs({
      ...prefs,
      styles: {
        colors: change.color ? { ...st.colors, [id]: change.color } : st.colors,
        widths: change.width ? { ...st.widths, [id]: change.width } : st.widths,
      },
    });
  };
  // The admin's defaults under the member's own choices.
  const baseStyles = useMemo(() => cleanStyles(defaultStyles), [defaultStyles]);
  const styles = useMemo<LineStyles>(
    () => ({ colors: { ...baseStyles.colors, ...prefs.styles.colors }, widths: { ...baseStyles.widths, ...prefs.styles.widths } }),
    [baseStyles, prefs.styles],
  );
  /** A style field's on / off switch: "emas.2" or a LuxBoom option. */
  const toggleOn = (t: string) => (t.startsWith("emas.") ? prefs.boom.emas[Number(t.slice(5))] : Boolean(prefs.boom[t as keyof BoomOptions]));
  const flipToggle = (t: string) => {
    if (t.startsWith("emas.")) emaOpt(Number(t.slice(5)));
    else boomOpt(t as keyof Omit<BoomOptions, "emas" | "tableRows">);
  };
  const resetStyles = (p: Panel) => {
    const ids = new Set(STYLE_FIELDS[p].map((f) => f.id));
    const keep = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => !ids.has(k)));
    // DVRS: its average and the shown parts go back too.
    const { dvrsBg, dvrsAvgOn, dvrsNewHigh, dvrsBefore, dvrsCross, dvrsScores, dvrsType, dvrsLength } = DEFAULT_BOOM;
    const boom = p === "dvrs" ? { ...prefs.boom, dvrsBg, dvrsAvgOn, dvrsNewHigh, dvrsBefore, dvrsCross, dvrsScores, dvrsType, dvrsLength } : prefs.boom;
    changePrefs({ ...prefs, boom, styles: { colors: keep(prefs.styles.colors), widths: keep(prefs.styles.widths) } });
  };

  // A choice only in this browser (not yet on the account the page was built from): fetched once.
  const benchTried = useRef(new Set<string>());
  useEffect(() => {
    const want = prefs.rsBench;
    const p = payloadRef.current;
    const key = `${p.exchange}:${p.symbol}:${p.tf}:${want}`;
    if (demo || replayFull.current || !want || p.benchmark === want || !p.benchmark || benchTried.current.has(key)) return;
    benchTried.current.add(key);
    startTransition(async () => {
      const res = await chartData(p.exchange, p.symbol, p.tf, fullKey.current === `${p.exchange}:${p.symbol}:${p.tf}`, want).catch(staleOrNull);
      const now = payloadRef.current;
      if (res?.ok && now.exchange === p.exchange && now.symbol === p.symbol && now.tf === p.tf) setPayload(res.payload);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.rsBench, payload.symbol, payload.tf]);

  /** LuxRS against another index: saved with the settings, and the chart is fetched again. */
  const setRsBench = (sym: string) => {
    const choice = CHART_RS_BENCHMARKS.find((b) => b.symbol === sym) ?? CHART_RS_BENCHMARKS[0];
    changePrefs({ ...prefs, rsBench: choice.symbol });
    if (demo) {
      toast("The sample chart compares with Nifty 500 only", { tone: "error" });
      return;
    }
    const p = payloadRef.current;
    startTransition(async () => {
      const res = await chartData(p.exchange, p.symbol, p.tf, fullKey.current === `${p.exchange}:${p.symbol}:${p.tf}`, choice.symbol).catch(staleOrNull);
      const now = payloadRef.current;
      if (!res?.ok || now.exchange !== p.exchange || now.symbol !== p.symbol) return;
      setPayload(res.payload);
      if (res.payload.benchmark === choice.symbol) toast(`Now comparing with ${choice.name}`);
      else toast(`${choice.name} prices arrive with the next scan; showing ${benchName(res.payload.benchmark)} for now`, { tone: "error" });
    });
  };
  const changePrefs = (next: Prefs) => {
    setPrefs(next);
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(next)); markSettingsChanged();
    } catch {
      // Private mode: preferences last for this visit.
    }
  };

  // ── Drawings: save (debounced) ──
  const serialize = useCallback((): SavedDrawing[] => {
    const chart = chartRef.current;
    // In a replay the chart holds only the bars so far (the same bars, from the start): drawings
    // are placed against the whole chart.
    const p = replayFull.current ?? payloadRef.current;
    if (!chart) return [];
    const lastIdx = p.candles.time.length - 1;
    const lastT = p.candles.time[lastIdx];
    const out: SavedDrawing[] = [];
    for (const id of ids.current) {
      const o = chart.getOverlayById(id);
      if (!o) continue;
      const points = o.points.map((pt) => {
        const v = Number(pt.value);
        if (typeof pt.timestamp === "number") return { t: pt.timestamp, v };
        if (typeof pt.dataIndex === "number" && pt.dataIndex >= 0 && pt.dataIndex <= lastIdx) return { t: p.candles.time[pt.dataIndex], v };
        const ahead = Math.max(1, Math.round((pt.dataIndex ?? lastIdx + 1) - lastIdx));
        return { t: lastT, v, a: ahead };
      });
      if (points.some((pt) => !Number.isFinite(pt.v))) continue;
      const ext = o.extendData as { text?: string; emoji?: string; style?: DrawStyle; path?: number[]; fx?: number; fxs?: number[]; hidden?: boolean } | null;
      const fxs = ext?.fxs?.some((f) => f) ? ext.fxs : undefined;
      const fx = Number(ext?.fx);
      const text = ext?.text;
      const emoji = ext?.emoji;
      const style = ext?.style;
      const path = ext?.path;
      out.push({ name: o.name as ToolId, points, ...(text ? { text } : {}), ...(emoji ? { emoji } : {}), ...(o.lock ? { lock: true } : {}), ...(style ? { style } : {}), ...(path ? { path } : {}), ...(fx ? { fx } : {}), ...(fxs ? { fxs } : {}), ...(ext?.hidden ? { hidden: true } : {}) });
    }
    return [...out, ...unplaced.current].slice(0, 200);
  }, []);

  // ── Undo / redo: snapshots of all drawings, one per change ──
  const snap = useRef<SavedDrawing[] | null>(null);
  const undoStack = useRef<SavedDrawing[][]>([]);
  const redoStack = useRef<SavedDrawing[][]>([]);
  const [, setHistoryTick] = useState(0);

  const flushRef = useRef<() => void>(() => undefined);
  const scheduleSave = useCallback((record = true) => {
    if (!loaded.current) return;
    if (record) {
      const now = serialize();
      if (snap.current && JSON.stringify(now) !== JSON.stringify(snap.current)) {
        undoStack.current = [...undoStack.current, snap.current].slice(-50);
        redoStack.current = [];
      }
      snap.current = now;
      setHistoryTick((n) => n + 1);
    }
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    setSaveState("saving");
    saveTimer.current = window.setTimeout(() => flushRef.current(), 700);
  }, [serialize]);

  // Callbacks every drawing gets, new or restored.
  const freeMove = useRef<{ id: string; sx: number; sy: number; px: number; py: number } | null>(null);
  const magnetRef = useRef(false);
  const handlers = useMemo<Partial<OverlayCreate>>(
    () => ({
      onDrawEnd: (e) => {
        const id = e.overlay.id;
        // A brush stroke is only ever drawn by dragging: a bare press leaves nothing behind.
        if (e.overlay.name === "lbBrush" && !(e.overlay.extendData as { path?: number[] } | null)?.path) {
          if (pendingId.current === id) pendingId.current = null;
          window.setTimeout(() => chartRef.current?.removeOverlay(id), 0);
          return false;
        }
        // A point placed on the price scale has a price but no time; KLineCharts would draw it at the
        // left edge. Pin it one bar past the last candle, where saving puts it anyway.
        const pts = e.overlay.points;
        if (pts.some((pt) => typeof pt.timestamp !== "number" && typeof pt.dataIndex !== "number")) {
          const next = payloadRef.current.candles.time.length;
          chartRef.current?.overrideOverlay({
            id,
            points: pts.map((pt) =>
              typeof pt.timestamp === "number" || typeof pt.dataIndex === "number" ? pt : { dataIndex: next, value: pt.value },
            ),
          });
        }
        if (e.overlay.name === "parallelStraightLine") {
          // Where the last click fell along the channel doesn't matter, only how far from the first line it was:
          // that point is kept straight above or below the first, so the channel stays put on any scale.
          const chart = chartRef.current;
          const now = chart?.getOverlayById(id)?.points ?? [];
          const px = (chart?.convertToPixel(now as never, { paneId: "candle_pane" }) ?? []) as Partial<{ x: number; y: number }>[];
          if (chart && px.length === 3 && px.every((q) => typeof q.x === "number" && typeof q.y === "number")) {
            const at = px as { x: number; y: number }[];
            const [q] = chart.convertFromPixel([{ x: at[0].x, y: at[0].y + channelGap(at) }], { paneId: "candle_pane" }) as { value?: number }[];
            if (typeof q?.value === "number") chart.overrideOverlay({ id, points: [now[0], now[1], { ...now[0], value: q.value }] });
          }
        }
        ids.current.add(id);
        chartRef.current?.overrideOverlay({ id, zLevel: ids.current.size });
        pendingId.current = null;
        setTool(null);
        if (e.overlay.name === "lbText") setTextEdit({ id, value: "", fresh: true });
        else {
          scheduleSave();
          // The new drawing's style bar stays up while the tool is ready for the next one.
          setSelected(id);
          rearmRef.current(e.overlay.name as ToolId);
        }
        return false;
      },
      // Text and emoji move freely with the magnet off (TradingView): the point keeps its bar, and
      // extendData.fx the fraction of a bar beyond it, so they never snap to candles.
      onPressedMoveStart: (e) => {
        const chart = chartRef.current;
        const o = e.overlay;
        freeMove.current = null;
        if (!chart || magnetRef.current || (o.name !== "lbText" && o.name !== "lbEmoji") || !o.points[0]) return false;
        const at = chart.convertToPixel(o.points[0] as never, { paneId: "candle_pane" }) as { x?: number; y?: number };
        if (typeof at.x !== "number" || typeof at.y !== "number") return false;
        const fx = Number((o.extendData as { fx?: number } | null)?.fx) || 0;
        freeMove.current = { id: o.id, sx: Number(e.x), sy: Number(e.y), px: at.x + fx * chart.getBarSpace(), py: at.y };
        return false;
      },
      onPressedMoving: (e) => {
        const chart = chartRef.current;
        const m = freeMove.current;
        if (!chart || !m || m.id !== e.overlay.id) return false;
        const tx = m.px + Number(e.x) - m.sx;
        const ty = m.py + Number(e.y) - m.sy;
        const [pt] = chart.convertFromPixel([{ x: tx, y: ty }], { paneId: "candle_pane" }) as { dataIndex?: number; timestamp?: number; value?: number }[];
        if (!pt || typeof pt.value !== "number") return true;
        const point = typeof pt.timestamp === "number" ? { timestamp: pt.timestamp, value: pt.value } : { dataIndex: pt.dataIndex, value: pt.value };
        const bx = (chart.convertToPixel(point as never, { paneId: "candle_pane" }) as { x?: number }).x;
        const fx = typeof bx === "number" ? Math.round(((tx - bx) / chart.getBarSpace()) * 1000) / 1000 : 0;
        chart.overrideOverlay({ id: m.id, points: [point], extendData: { ...((e.overlay.extendData as object | null) ?? {}), fx } });
        return true;
      },
      // Text: a light box while the mouse is over it (the full box once selected).
      onMouseEnter: (e) => {
        if (e.overlay.name === "lbText") chartRef.current?.overrideOverlay({ id: e.overlay.id, extendData: { ...((e.overlay.extendData as object | null) ?? {}), hover: true } });
        return false;
      },
      onMouseLeave: (e) => {
        if (e.overlay.name === "lbText") chartRef.current?.overrideOverlay({ id: e.overlay.id, extendData: { ...((e.overlay.extendData as object | null) ?? {}), hover: false } });
        return false;
      },
      onPressedMoveEnd: () => {
        freeMove.current = null;
        scheduleSave();
        return false;
      },
      onRemoved: (e) => {
        if (ids.current.delete(e.overlay.id)) scheduleSave();
        setSelected((s) => (s === e.overlay.id ? null : s));
        return false;
      },
      onSelected: (e) => {
        setSelected(e.overlay.id);
        // A rectangle shows its 8 resize handles while selected.
        if (BOXED.has(e.overlay.name)) chartRef.current?.overrideOverlay({ id: e.overlay.id, extendData: { ...((e.overlay.extendData as object | null) ?? {}), handles: true } });
        return false;
      },
      onDeselected: (e) => {
        setSelected((s) => (s === e.overlay.id ? null : s));
        if (BOXED.has(e.overlay.name)) chartRef.current?.overrideOverlay({ id: e.overlay.id, extendData: { ...((e.overlay.extendData as object | null) ?? {}), handles: false } });
        return false;
      },
      onDoubleClick: (e) => {
        if (e.overlay.name === "lbText") {
          const text = (e.overlay.extendData as { text?: string } | null)?.text ?? "";
          setTextEdit({ id: e.overlay.id, value: text, fresh: false, original: text });
        } else if (WORDS.has(e.overlay.name) && !e.overlay.lock) {
          // Lines, channels and shapes: double-click to write on them.
          setSelected(e.overlay.id);
          const text = (e.overlay.extendData as { text?: string } | null)?.text ?? "";
          setTextEdit({ id: e.overlay.id, value: text, fresh: false, original: text });
        }
        return false;
      },
    }),
    [scheduleSave],
  );

  const restore = useCallback(
    (chart: Chart, list: SavedDrawing[]) => {
      const lastIdx = payloadRef.current.candles.time.length - 1;
      for (const d of list) {
        if (ALL_TOOLS.find((t) => t.id === d.name)?.pro && !proRef.current) {
          unplaced.current.push(d);
          continue;
        }
        const id = chart.createOverlay({ ...NO_AXIS_MARKS,
          name: d.name,
          groupId: GROUP,
          points: d.points.map((pt) => (pt.a ? { dataIndex: lastIdx + pt.a, value: pt.v } : { timestamp: pt.t, value: pt.v })),
          extendData: { ...(d.text ? { text: d.text } : {}), ...(d.emoji ? { emoji: d.emoji } : {}), ...(d.path ? { path: d.path } : {}), ...(d.fx ? { fx: d.fx } : {}), ...(d.fxs ? { fxs: d.fxs } : {}), ...(d.hidden ? { hidden: true } : {}), style: d.style ?? defaultStyle(d.name) },
          styles: overlayStyles(d.name, d.style ?? defaultStyle(d.name)),
          lock: d.lock ?? false,
          visible: !d.hidden,
          ...handlers,
        }) as string | null;
        if (id) {
          ids.current.add(id);
          chart.overrideOverlay({ id, zLevel: ids.current.size });
        }
      }
    },
    [handlers],
  );

  /** Swaps the drawings on the chart for this list. */
  const showDrawings = useCallback(
    (chart: Chart, list: SavedDrawing[]) => {
      const old = [...ids.current];
      ids.current.clear();
      for (const id of old) chart.removeOverlay(id);
      unplaced.current = [];
      restore(chart, list);
      snap.current = serialize();
    },
    [restore, serialize],
  );
  /** Another device's changes came in: earlier snapshots don't have them, so undo starts afresh. */
  const clearHistory = useCallback(() => {
    undoStack.current = [];
    redoStack.current = [];
    setHistoryTick((n) => n + 1);
  }, []);

  /** Saves this stock's drawings now, merged with what another device saved meanwhile. */
  const flushSave = useCallback(() => {
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (!loaded.current) return;
    const p = payloadRef.current;
    const at = base.current;
    const list = serialize();
    unsaved.current = false;
    saving.current++;
    // The other side of a split view shows the same drawings straight away.
    splitCh.current?.postMessage({ t: "draw", from: selfId.current, ex: p.exchange, sym: p.symbol, list });
    saveQueue.current = saveQueue.current.then(async () => {
      try {
        const merged = await saveMerged(demo || p.exchange === "MKT", p.exchange, p.symbol, at.list, list);
        saving.current--;
        if (base.current !== at) return;
        const chart = chartRef.current;
        if (merged && chart && !savePending() && !busyRef.current) {
          showDrawings(chart, merged);
          clearHistory();
          at.list = merged;
        } else {
          // Changes from elsewhere not shown yet stay out of the base, so the next save still sees them as new.
          at.list = list;
        }
        if (!savePending()) setSaveState("saved");
      } catch (e) {
        saving.current--;
        console.error("save drawings:", e);
        if (base.current !== at) return;
        // Tried again with the next change, or when the tab is looked at or back online.
        unsaved.current = true;
        setSaveState("error");
      }
    });
  }, [clearHistory, demo, serialize, showDrawings]);
  flushRef.current = flushSave;

  /** Brings in the saved drawings; until they arrive nothing is saved, so they can't be overwritten. */
  const loadSaved = useCallback(
    (tries = 0) => {
      const p = payloadRef.current;
      const at = base.current;
      // Moved on to another stock meanwhile: these drawings aren't for this chart.
      const stale = () => base.current !== at || !chartRef.current || loaded.current;
      loadDrawings(demo || p.exchange === "MKT", p.exchange, p.symbol).then(
        (list) => {
          if (stale()) return;
          const drawnMeanwhile = ids.current.size > 0;
          restore(chartRef.current!, list);
          at.list = list;
          snap.current = serialize();
          loaded.current = true;
          setSaveState("idle");
          if (drawnMeanwhile) scheduleSave(false);
        },
        (e) => {
          console.error("load drawings:", e);
          if (stale()) return;
          setSaveState("loaderror");
          const again = () => {
            if (stale()) return;
            if (document.hidden) window.setTimeout(again, 5000);
            else loadSaved(tries + 1);
          };
          window.setTimeout(again, Math.min(30_000, 2000 * 2 ** tries));
        },
      );
    },
    [demo, restore, scheduleSave, serialize],
  );

  // Anchored VWAP and the volume profiles: their sums come from the server.
  useEffect(() => {
    setVolumeToolFetcher(async (kind, bars) => {
      const res = await volumeToolFor(kind, bars);
      if (!res.ok) return null;
      return (kind === "vwap" ? res.vwap : res.profile) ?? null;
    });
  }, []);

  // TTM Squeeze with the member's own inputs: asked of the server (the chart brings the defaults).
  const sqzIn = prefs.sqzIn ?? SQZ_DEFAULTS;
  const sqzCustom = (["length", "bb", "kc1", "kc2", "kc3"] as const).some((k) => sqzIn[k] !== SQZ_DEFAULTS[k]);
  const sqzKey = (p: ChartPayload) => `${p.exchange}:${p.symbol}:${p.tf}:${p.candles.time.length}:${p.candles.close[p.candles.close.length - 1]}:${sqzIn.length},${sqzIn.bb},${sqzIn.kc1},${sqzIn.kc2},${sqzIn.kc3}`;
  const [sqzOwn, setSqzOwn] = useState<{ key: string; sqz: ChartPayload["sqz"] } | null>(null);
  useEffect(() => {
    if (!prefs.panels.sqz || !sqzCustom) return;
    const key = sqzKey(payload);
    if (sqzOwn?.key === key) return;
    const t = window.setTimeout(() => {
      const { high, low, close } = payload.candles;
      squeezeFor({ high, low, close }, { length: sqzIn.length, bb: sqzIn.bb, kc1: sqzIn.kc1, kc2: sqzIn.kc2, kc3: sqzIn.kc3 })
        .then((res) => {
          if (res.ok) setSqzOwn({ key, sqz: res.sqz });
        })
        .catch(() => undefined);
    }, 250);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload, prefs.panels.sqz, sqzCustom, sqzIn.length, sqzIn.bb, sqzIn.kc1, sqzIn.kc2, sqzIn.kc3]);

  // Tight pivots: always asked of the server, which answers admins only for now.
  const seesTight = demo || Boolean(me?.isAdmin);
  const tightIn = prefs.tightIn ?? TIGHT_IN;
  const tightOn = seesTight && (prefs.panels.tp || prefs.panels.tight);
  const tightSums = TIGHT_SUMS.map((k) => tightIn[k]).join();
  const tightChart = (p: ChartPayload) => `${p.exchange}:${p.symbol}:${p.tf}:${p.candles.time[0]}:${tightSums}`;
  const tightKey = (p: ChartPayload) => `${tightChart(p)}:${p.candles.time.length}:${p.candles.close[p.candles.close.length - 1]}`;
  const [tightOwn, setTightOwn] = useState<{ key: string; chart: string; data: NonNullable<Extend["tight"]>["data"] } | null>(null);
  // While the next answer is on its way (a new bar, a replay step) the last one stays, unless it knows later bars.
  const tightData = (p: ChartPayload) => (tightOwn && tightOwn.chart === tightChart(p) && (tightOwn.key === tightKey(p) || (tightOwn.data?.r.length ?? 0) < p.candles.time.length) ? tightOwn.data : undefined);
  useEffect(() => {
    if (!tightOn) return;
    const key = tightKey(payload);
    const chart = tightChart(payload);
    if (tightOwn?.key === key) return;
    let current = true;
    const t = window.setTimeout(() => {
      const { high, low, close } = payload.candles;
      tightFor({ high, low, close }, tightIn)
        .then((res) => {
          if (res.ok && current) setTightOwn({ key, chart, data: res.tight });
        })
        .catch(() => undefined);
    }, 100);
    return () => {
      current = false;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload, tightOn, tightSums]);

  // DVRS with the member's own average: also asked of the server (EMA 21 comes with the chart).
  const { dvrsType, dvrsLength } = prefs.boom;
  const dvrsCustom = dvrsType !== DEFAULT_BOOM.dvrsType || dvrsLength !== DEFAULT_BOOM.dvrsLength;
  const dvrsKey = (p: ChartPayload) => `${p.exchange}:${p.symbol}:${p.tf}:${p.benchmark}:${p.dvrs?.rs.length}:${p.dvrs?.rs.at(-1)}:${dvrsType}${dvrsLength}`;
  const [dvrsOwn, setDvrsOwn] = useState<{ key: string; dvrs: Pick<NonNullable<ChartPayload["dvrs"]>, "avg" | "up" | "down" | "bg" | "ts"> } | null>(null);
  useEffect(() => {
    const rs = payload.dvrs?.rs;
    if (!prefs.panels.dvrs || !dvrsCustom || !rs) return;
    const key = dvrsKey(payload);
    if (dvrsOwn?.key === key) return;
    const t = window.setTimeout(() => {
      dvrsAverageFor(rs, { type: dvrsType, length: dvrsLength })
        .then((res) => {
          if (res.ok) setDvrsOwn({ key, dvrs: res.dvrs });
        })
        .catch(() => undefined);
    }, 250);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload, prefs.panels.dvrs, dvrsCustom, dvrsType, dvrsLength]);

  // ── The chart itself ──
  const extend = useCallback(
    (p: ChartPayload): Extend => ({ p: p.dvrs && dvrsCustom && dvrsOwn?.key === dvrsKey(p) ? { ...p, dvrs: { ...p.dvrs, ...dvrsOwn.dvrs } } : p, pal: styledPalette(palette(theme), styles), boom: { ...prefs.boom, volumeCandles: true }, compact, styles, kind, sqz: sqzOwn && sqzOwn.key === sqzKey(p) ? sqzOwn.sqz : undefined, tight: { data: tightData(p), is: tightIn } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [theme, prefs.boom, styles, compact, kind, sqzOwn, dvrsOwn, tightOwn, prefs.tightIn],
  );

  const toData = (p: ChartPayload, ha: boolean) => {
    const c = p.candles;
    const a = ha ? heikinAshi(c.open, c.high, c.low, c.close) : null;
    return c.time.map((timestamp, i) => ({
      timestamp,
      open: a ? a.ho[i] : c.open[i],
      high: a ? a.hh[i] : c.high[i],
      low: a ? a.hl[i] : c.low[i],
      close: a ? a.hc[i] : c.close[i],
      volume: Number.isFinite(c.volume[i]) ? c.volume[i] : 0,
    }));
  };

  // Create once.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    registerLuxIndicators();
    registerTextOverlay();
    readyTools();
    const narrow = window.matchMedia("(max-width: 720px)").matches;
    const chart = init(box, {
      timezone: "UTC",
      locale: "en-US",
      // Never "0.0₃4": small values (LuxRS of a low-priced stock) are written out in full.
      decimalFoldThreshold: 12,
      styles: chartStyles(resolvedTheme(), readPrefs().panels.boom, narrow, readPrefs().logScale === true, readKind(), readPrefs().candles),
      customApi: {
        formatDate: (_f, ts, _fmt, type) => (type === 2 ? fmtAxis(ts) : fmtWhen(ts)),
      },
    });
    if (!chart) return;
    chartRef.current = chart;
    // A panel whose drawing fails must never freeze (touchScale.ts hardenCanvases).
    hardenCanvases(chart);
    // Tests only (the demo build): which candles are on screen.
    if (demo) (window as unknown as { __lbChart?: Chart }).__lbChart = chart;
    chart.setPriceVolumePrecision(2, 0);
    const onCross = (d?: { dataIndex?: number; kLineData?: KLineData }) => {
      const list = chart.getDataList();
      const i = d?.dataIndex;
      // Off the candles: the header goes back to the latest price and change.
      // Today's candle (the newest) shows just its price and change, as TradingView does; older candles show O / H / L / C.
      if (!d?.kLineData || i == null || i < 0 || i >= list.length - 1) return setHover(null);
      setHover({ k: d.kLineData, prev: i > 0 ? list[i - 1].close : null });
    };
    chart.subscribeAction(ActionType.OnCrosshairChange, onCross);
    chart.setOffsetRightDistance(narrow ? 40 : 80);
    // Screen turned or resized: also release any panel the size change left behind.
    let roRaf = 0;
    const ro = new ResizeObserver(() => {
      chart.resize();
      cancelAnimationFrame(roRaf);
      roRaf = requestAnimationFrame(() => unstickChart(chart));
    });
    ro.observe(box);
    // Phones: drag the price scale / move candles up and down, as on TradingView.
    // While one panel is full screen it is the only one (no borders to grab).
    // Top to bottom, in the order the member arranged them (the touch code finds borders by this order).
    const shownPanes = () => (maxRef.current ? [maxRef.current.id] : paneIds(chart).filter((id) => id === "candle_pane" || (chart.getSize(id)?.height ?? 0) > 1));
    // Desktop: resting the mouse on a stock in a list starts loading its chart, so the click opens it at once.
    let hoverTimer = 0;
    const onHover = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      window.clearTimeout(hoverTimer);
      const el = (e.target as HTMLElement).closest?.("[data-chart]") as HTMLElement | null;
      const want = el?.dataset.chart;
      if (!want) return;
      hoverTimer = window.setTimeout(() => {
        const [ex, sym] = want.split(":");
        const p = payloadRef.current;
        if (ex === "MKT" || (ex === p.exchange && sym === p.symbol)) return;
        prefetchChart(ex, sym, isIntraday(p.tf) ? "D" : p.tf, prefsRef.current.rsBench);
      }, 150);
    };
    document.addEventListener("pointerover", onHover);
    // A panel's table grew or shrank (two rows on a narrow screen, another stock): match its top gap.
    onTableRoom(() => {
      for (const [name, id] of [["LUXRS", PANES.rs], ["LUXDVRS", PANES.dvrs], ["LUXVOL", PANES.vol], ["LUXRSI", PANES.rsi], ["LUXTN", PANES.tight]] as const) {
        if (tableRoom[name] && chart.getIndicatorByPaneId(id, name)) chart.setPaneOptions({ id, gap: { top: tableRoom[name], bottom: 0.1 } });
      }
    });
    // Phones: tap for the crosshair, drag to move it (the chart stays still), tap again to put it away.
    // First of the touch handlers, so while the crosshair is up no other one sees the finger.
    const detachDrag = touchCrosshair(chart, box, shownPanes, () => toolRef.current !== null || pendingId.current !== null || selectedRef.current !== null);
    const detachTouch = attachTouchPriceScale(chart, box, shownPanes, () => pendingId.current !== null || selectedRef.current !== null, saveHeight, (id) => toggleMaxRef.current(id));
    // Desktop: a double-click inside a panel (not while drawing or with a drawing selected) does the same.
    const onDbl = (e: MouseEvent) => {
      if (toolRef.current || pendingId.current || selectedRef.current) return;
      const r = box.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      for (const id of shownPanes()) {
        const m = chart.getSize(id, DomPosition.Main);
        if (m && x >= m.left && x <= m.left + m.width && y >= m.top && y <= m.top + m.height) {
          toggleMaxRef.current(id);
          return;
        }
      }
    };
    // At once on the second press (TradingView feels instant); the browser's own double-click comes
    // only when that press is released.
    let lastDown = { t: 0, x: 0, y: 0 };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      const quick = e.timeStamp - lastDown.t < 400 && Math.hypot(e.clientX - lastDown.x, e.clientY - lastDown.y) < 8;
      lastDown = quick ? { t: 0, x: 0, y: 0 } : { t: e.timeStamp, x: e.clientX, y: e.clientY };
      if (quick) onDbl(e);
    };
    box.addEventListener("pointerdown", onDown, true);
    // Desktop: KLineCharts resizes panels by dragging their borders itself; remember the result.
    const onPointerUp = () => {
      // Never while a panel is full screen (a tap on a phone also sends a mouse "up").
      if (maxRef.current) return;
      const saved = readHeights();
      let moved = false;
      for (const id of Object.values(PANES)) {
        const h = chart.getSize(id)?.height;
        if (h && Math.abs(h - (saved[id] ?? 0)) > 1) {
          saveHeight(id, h);
          moved = true;
        }
      }
      // After a border drag: every panel laid out and drawn again together (as after a phone drag).
      if (moved) requestAnimationFrame(() => unstickChart(chart));
    };
    box.addEventListener("mouseup", onPointerUp);
    const detachTime = attachTimeAxis(chart, box, () => {
      const phone = window.matchMedia("(max-width: 720px)").matches;
      const width = box.clientWidth;
      chart.setBarSpace(phone ? Math.max(6, Math.min(40, (width - 100) / 22)) : Math.max(4, Math.min(12, width / 140)));
      box.dataset.barSpace = String(chart.getBarSpace());
      chart.scrollToRealTime(200);
    });
    const detachPinch = attachPinch(chart, box);
    const detachFling = attachFling(chart, box);
    const detachMousePan = attachMousePan(chart, box, shownPanes, () => pendingId.current !== null || selectedRef.current !== null);
    const detachLog = new URLSearchParams(window.location.search).get("debug") === "touch" ? debugTouchLog(chart, box) : () => {};
    return () => {
      detachLog();
      chart.unsubscribeAction(ActionType.OnCrosshairChange, onCross);
      onTableRoom(null);
      document.removeEventListener("pointerover", onHover);
      window.clearTimeout(hoverTimer);
      detachTouch();
      detachTime();
      detachDrag();
      detachPinch();
      detachFling();
      detachMousePan();
      box.removeEventListener("mouseup", onPointerUp);
      box.removeEventListener("pointerdown", onDown, true);
      ro.disconnect();
      dispose(box);
      chartRef.current = null;
      ids.current.clear();
      loaded.current = false;
    };
  }, []);

  // Data and indicators: on first load and whenever the page brings new candles (refresh, D / W).
  const lastKey = useRef("");
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const prev = payloadRef.current;
    const key = `${payload.exchange}:${payload.symbol}:${payload.tf}`;
    const first = lastKey.current === "";
    const switched = key !== lastKey.current;
    // Another stock in the same chart (as TradingView does it: no rebuild, the zoom stays).
    const newStock = !first && (prev.exchange !== payload.exchange || prev.symbol !== payload.symbol);
    if (newStock) {
      // A drawing change still waiting to be saved belongs to the stock we're leaving.
      if (saveTimer.current !== null || unsaved.current) flushSave();
      base.current = { list: [] };
      unsaved.current = false;
      cancelPending();
      setTool(null);
      setSelected(null);
      setTextEdit(null);
      loaded.current = false;
      const old = [...ids.current];
      ids.current.clear();
      for (const id of old) chart.removeOverlay(id);
      unplaced.current = [];
      undoStack.current = [];
      redoStack.current = [];
      snap.current = null;
      setHistoryTick((n) => n + 1);
      setSaveState("idle");
    }
    payloadRef.current = payload;
    lastKey.current = key;
    chart.setPriceVolumePrecision(decimals.n, 0);
    chart.applyNewData(toData(payload, kind === "ha"));
    if (keepView.current && !switched) {
      const { to, added } = keepView.current;
      chart.scrollToDataIndex(to + added - 1);
    }
    keepView.current = null;
    if (first) {
      const width = boxRef.current?.clientWidth ?? 800;
      // Phones open on about a month of candles, like TradingView's app (22 trading days across
      // the plot, which leaves out the price scale and the space right of the last candle);
      // desktops show a few months.
      const phone = window.matchMedia("(max-width: 720px)").matches;
      chart.setBarSpace(phone ? Math.max(6, Math.min(40, (width - 100) / 22)) : Math.max(4, Math.min(12, width / 140)));
      if (boxRef.current) boxRef.current.dataset.barSpace = String(chart.getBarSpace());
    }
    if (first || switched) {
      // Few candles (a monthly chart has about 36): widen them to fill the screen rather than leave
      // most of it empty.
      const plot = (boxRef.current?.clientWidth ?? 800) - 120;
      const n = payload.candles.time.length;
      if (n > 0 && n * chart.getBarSpace() < plot * 0.9) chart.setBarSpace(Math.min(40, (plot * 0.9) / n));
      if (boxRef.current) boxRef.current.dataset.barSpace = String(chart.getBarSpace());
      chart.scrollToRealTime();
    }
    if (first || newStock) {
      // Drawings come once the chart has candles to place them on.
      loadSaved();
      if (first)
        void loadProOverlays().then((ok) => {
          proRef.current = ok;
          setProReady(ok);
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload, kind]);

  // ── Earnings: a boxed E at the bottom of the price panel on each results day, ≈E on the next
  //    expected one (TradingView). Its own request, members only; Chart settings can hide them. ──
  const [earn, setEarn] = useState<{ key: string; past: number[]; next: number | null } | null>(null);
  const earnOn = prefs.earnings !== false && !market;
  useEffect(() => {
    if (!earnOn) return;
    const key = `${payload.exchange}:${payload.symbol}`;
    if (earn?.key === key) return;
    let live = true;
    earningsFor(payload.exchange, payload.symbol)
      .then((e) => live && setEarn({ key, ...e }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [earnOn, payload.exchange, payload.symbol]);
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.removeOverlay({ groupId: "earnings" });
    if (!earnOn || !earn || earn.key !== `${payload.exchange}:${payload.symbol}`) return;
    const time = payloadRef.current.candles.time;
    const last = time.length - 1;
    if (last < 0) return;
    const daily = payload.tf === "D";
    const place = (t: number, next: boolean) => {
      let point: { timestamp: number } | { dataIndex: number } | null = null;
      if (t <= time[last]) {
        // Daily: the results day, or the next session if it fell on a holiday; weekly / monthly: its bar.
        const k = daily ? time.findIndex((x) => x >= t) : time.findLastIndex((x) => x <= t);
        if (k >= 0) point = { timestamp: time[k] };
      } else {
        // Past the last candle: weekdays (daily) or weeks ahead, in the empty space on the right.
        let n = 0;
        if (daily) for (let d = time[last] + 86_400_000; d <= t; d += 86_400_000) n += [0, 6].includes(new Date(d).getUTCDay()) ? 0 : 1;
        else n = Math.max(1, Math.round((t - time[last]) / ((payload.tf === "W" ? 7 : 30.4) * 86_400_000)));
        point = { dataIndex: last + n };
      }
      if (!point) return;
      const color = next ? "#e040fb" : "#787b86";
      chart.createOverlay(
        {
          name: "lbEarnings",
          groupId: "earnings",
          lock: true,
          points: [{ ...point, value: 0 }],
          extendData: { next },
          styles: { text: { style: "stroke_fill", color, size: 12, weight: 700, family: TV_FONT, backgroundColor: palette(theme).bg, borderColor: color, borderSize: 1.5, borderRadius: 3, paddingLeft: 4, paddingRight: 4, paddingTop: 3, paddingBottom: 2 } },
        } as OverlayCreate,
        "candle_pane",
      );
    };
    const seen = new Set<number>();
    for (const t of earn.past) if (!seen.has(t)) (seen.add(t), place(t, false));
    if (earn.next) place(earn.next, true);
  }, [earn, earnOn, payload, kind, theme]);

  // ── Splits and bonuses: a boxed "S 2:1" on each ex-date, a row above the E markers. Prices are already
  //    adjusted for them; the marker shows where. Its own request, members only; Chart settings can hide them. ──
  const [splitList, setSplitList] = useState<{ key: string; list: { t: number; ratio: number }[] } | null>(null);
  const splitsOn = prefs.splits !== false && !market;
  useEffect(() => {
    if (!splitsOn) return;
    const key = `${payload.exchange}:${payload.symbol}`;
    if (splitList?.key === key) return;
    let live = true;
    splitsFor(payload.exchange, payload.symbol)
      .then((list) => live && setSplitList({ key, list }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splitsOn, payload.exchange, payload.symbol]);
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.removeOverlay({ groupId: "splits" });
    if (!splitsOn || !splitList || splitList.key !== `${payload.exchange}:${payload.symbol}`) return;
    const time = payloadRef.current.candles.time;
    const last = time.length - 1;
    if (last < 0) return;
    const daily = payload.tf === "D";
    const color = "#2962ff";
    for (const { t, ratio } of splitList.list) {
      if (t > time[last] || t < time[0]) continue;
      const k = daily ? time.findIndex((x) => x >= t) : time.findLastIndex((x) => x <= t);
      if (k < 0) continue;
      chart.createOverlay(
        {
          name: "lbEarnings",
          groupId: "splits",
          lock: true,
          points: [{ timestamp: time[k], value: 0 }],
          extendData: { text: `S ${ratioText(ratio)}`, lift: 24 },
          styles: { text: { style: "stroke_fill", color, size: 12, weight: 700, family: TV_FONT, backgroundColor: palette(theme).bg, borderColor: color, borderSize: 1.5, borderRadius: 3, paddingLeft: 4, paddingRight: 4, paddingTop: 3, paddingBottom: 2 } },
        } as OverlayCreate,
        "candle_pane",
      );
    }
  }, [splitList, splitsOn, payload, kind, theme]);

  // Pro's overlays arrive after the first paint: place the saved drawings that need them.
  useEffect(() => {
    const chart = chartRef.current;
    if (!proReady || !chart || !loaded.current || !unplaced.current.length) return;
    const waiting = unplaced.current;
    unplaced.current = [];
    restore(chart, waiting);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proReady]);

  // Markets: a countdown to the next candle under the last-price tag (stocks arrive with the scans, so none).
  useEffect(() => {
    if (!market) return;
    let raf = 0;
    let lastText = "";
    const step = () => {
      raf = requestAnimationFrame(step);
      const el = countRef.current;
      const chart = chartRef.current;
      const box = boxRef.current;
      if (!el || !chart || !box) return;
      const data = chart.getDataList();
      const bar = data[data.length - 1];
      const axis = chart.getSize("candle_pane", DomPosition.YAxis);
      const pane = chart.getSize("candle_pane", DomPosition.Main);
      const y = bar ? chart.convertToPixel({ value: bar.close }, { paneId: "candle_pane" }) : null;
      const py = y && !Array.isArray(y) ? y.y : undefined;
      if (!bar || !axis || !pane || py === undefined || py < 0 || py > pane.height - 30 || replayFull.current) {
        if (!el.hidden) el.hidden = true;
        return;
      }
      const t = bar.timestamp;
      const d = new Date(t);
      const next =
        tf === "D" ? t + 86_400_000 : tf === "W" ? t + 7 * 86_400_000 : tf === "M" ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) : t + Number(tf) * 60_000;
      const left = Math.max(0, Math.floor((next - Date.now()) / 1000));
      const dd = Math.floor(left / 86400);
      const hh = Math.floor((left % 86400) / 3600);
      const mm = Math.floor((left % 3600) / 60);
      const ss = left % 60;
      const two = (n: number) => String(n).padStart(2, "0");
      const text = dd > 0 ? `${dd}d ${hh}h` : hh > 0 ? `${two(hh)}:${two(mm)}:${two(ss)}` : `${two(mm)}:${two(ss)}`;
      const both = `${price(bar.close)}\n${text}`;
      if (both !== lastText) {
        el.textContent = both;
        lastText = both;
      }
      el.hidden = false;
      el.style.left = `${box.offsetLeft + axis.left}px`;
      el.style.width = `${axis.width}px`;
      el.style.top = `${box.offsetTop + pane.top + py - (compact ? 9 : 10)}px`;
      el.style.background = bar.close >= bar.open ? TV_UP : TV_DOWN;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [market, tf, compact]);

  // Indicators, panes and styles follow the payload, theme, screen size and the member's choices.
  // Done once per frame: while a chart opens, saved settings, chart type, theme and data arrive one after
  // another, and rebuilding every indicator for each of them kept a phone busy for seconds.
  useEffect(() => {
    if (!chartRef.current) return;
    let raf = 0;
    const frame = requestAnimationFrame(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const ext = extend(payload);
    setEquivolume(chart, kind === "volume");
    // Setting the styles turns the price scale's auto-fit back on (a KLineCharts rule for yAxis.type).
    // A scale the member set by hand stays put, as on TradingView, unless the log setting changed.
    const yAx = (chart as Chart & { getDrawPaneById?(id: string): { getAxisComponent(): { getAutoCalcTickFlag(): boolean; setAutoCalcTickFlag(on: boolean): void } } | null }).getDrawPaneById?.("candle_pane")?.getAxisComponent();
    const manual = yAx ? !yAx.getAutoCalcTickFlag() && logRef.current === (prefs.logScale === true) : false;
    logRef.current = prefs.logScale === true;
    chart.setStyles(chartStyles(theme, prefs.panels.boom, compact, prefs.logScale === true, kind, prefs.candles));
    if (manual) yAx?.setAutoCalcTickFlag(false);
    // Markets: the price tag is drawn with its countdown under it (ct-countdown), so not by the library.
    if (market) chart.setStyles({ candle: { priceMark: { last: { text: { show: false } } } } });
    // Cross: TradingView's crosshair; Arrow and Demonstration: none.
    chart.setStyles({ crosshair: { show: cursorMode === "cross" } });
    const pal = ext.pal;
    const version = [Date.now()];
    // Switching panels while one is full screen: first put the sizes back.
    // A full-screen panel stays full screen through setting changes (L, A, colours…); only a double
    // tap ends it, or a panel being switched on or off (checked below, once the panels are synced).
    // The Object tree's stack: layers above the candles draw over them, those below draw behind them.
    const zOf = layerZ(fullOrder(prefs.layers, LAYER_DEFAULT));
    const sync = (name: string, paneId: string, on: boolean, height: number, styles?: object) => {
      const existing = chart.getIndicatorByPaneId(paneId, name);
      if (!on) {
        if (existing) chart.removeIndicator(paneId, name);
        return;
      }
      const z = name === "LUXTABLE" ? 50 : name === "LUXSTAGEBG" ? -200 : name === "LUXSTAGETABLE" ? 49 : paneId === "candle_pane" ? (zOf[name] ?? 0) : undefined;
      if (existing) chart.overrideIndicator({ name, extendData: ext, calcParams: version, styles, ...(z !== undefined ? { zLevel: z } : {}) }, paneId);
      else if (paneId === "candle_pane") chart.createIndicator({ name, extendData: ext, calcParams: version, styles, zLevel: z }, true, { id: paneId });
      else chart.createIndicator({ name, extendData: ext, calcParams: version, styles }, false, { id: paneId, height, minHeight: 60, gap: { ...TABLE_GAP, top: tableRoom[name] ?? TABLE_GAP.top } });
      // Room at the top for the panel's table (as tall as it draws), so the lines, bars and labels start below it.
      if (paneId !== "candle_pane") chart.setPaneOptions({ id: paneId, gap: { ...TABLE_GAP, top: tableRoom[name] ?? TABLE_GAP.top } });
    };
    const h = boxRef.current?.clientHeight ?? 600;
    // Pixels (KLineCharts reads values of 1 or more as pixels): the table's row plus a little air.
    const TABLE_GAP = { top: compact ? 40 : 34, bottom: 0.1 };
    // The deviation channel first, so it sits behind the candles LuxBoom draws.
    sync("LUXCHAN", "candle_pane", prefs.panels.chan, 0);
    sync("LUXAURA", "candle_pane", prefs.panels.aura, 0);
    // Stage analysis: its colours behind everything (fixed, not in the Object tree), the rest a layer.
    sync("LUXSTAGEBG", "candle_pane", prefs.panels.stage && Boolean(payload.stage), 0);
    sync("LUXSTAGE", "candle_pane", prefs.panels.stage && Boolean(payload.stage), 0);
    sync("LUXSTAGETABLE", "candle_pane", prefs.panels.stage && Boolean(payload.stage), 0);
    sync("LUXBOOM", "candle_pane", prefs.panels.boom, 0, { lines: pal.ema.map((color) => ({ color, size: 1 })) });
    sync("LUXPAC", "candle_pane", prefs.panels.pac, 0);
    sync("LUXCP", "candle_pane", prefs.panels.cp, 0);
    sync("LUXTIGHT", "candle_pane", seesTight && prefs.panels.tp, 0);
    sync("LUXAVWAP", "candle_pane", prefs.panels.avwap, 0);
    // LuxBoom's info table: its own layer, above every other indicator on the candles.
    sync("LUXTABLE", "candle_pane", prefs.panels.boom && prefs.boom.table, 0);
    const saved = readHeights();
    sync("LUXRS", PANES.rs, prefs.panels.rs && Boolean(payload.rs), saved[PANES.rs] ?? Math.round(h * (compact ? 0.2 : 0.22)), {
      lines: [{ color: pal.rsWeakBull }, { color: pal.rsFast }, { color: pal.rsSlow }],
    });
    sync("LUXDVRS", PANES.dvrs, prefs.panels.dvrs && Boolean(payload.dvrs), saved[PANES.dvrs] ?? Math.round(h * (compact ? 0.2 : 0.22)), {
      lines: [{ color: pal.dvrsLine }, { color: pal.dvrsAvg }],
    });
    sync("LUXRSI", PANES.rsi, prefs.panels.rsi, saved[PANES.rsi] ?? Math.round(h * (compact ? 0.16 : 0.18)), {
      lines: [{ color: pal.rsiLine }, { color: pal.rsiMa }],
    });
    sync("LUXSQZ", PANES.sqz, prefs.panels.sqz, saved[PANES.sqz] ?? Math.round(h * (compact ? 0.16 : 0.18)));
    sync("LUXTN", PANES.tight, seesTight && prefs.panels.tight, saved[PANES.tight] ?? Math.round(h * (compact ? 0.16 : 0.18)), { lines: [{ color: pal.tightLine }] });
    sync("LUXVOL", PANES.vol, prefs.panels.vol, saved[PANES.vol] ?? Math.round(h * (compact ? 0.16 : 0.18)), {
      lines: [{ color: pal.volUp }, { color: pal.volSma }],
    });
    // LuxRS, DVRS and LuxVol on a log scale (KLineCharts only offers log on the candles, so each panel's
    // axis is told directly). Volume's floor moves from 0 to 1 while it is logarithmic.
    for (const [id, on] of [[PANES.rs, prefs.logRs === true], [PANES.dvrs, prefs.logDvrs === true], [PANES.vol, prefs.logVol === true]] as const) {
      const axis = (chart as Chart & { getDrawPaneById?(id: string): { getAxisComponent(): { getType: () => string } } | null })
        .getDrawPaneById?.(id)
        ?.getAxisComponent();
      if (!axis) continue;
      axis.getType = () => (on ? "log" : "normal");
      if (id === PANES.vol) chart.overrideIndicator({ name: "LUXVOL", minValue: on ? 1 : 0 }, id);
    }
    orderPanes(chart, fullOrder(prefs.paneOrder, PANE_DEFAULT));
    if (maxRef.current) {
      const shown = Object.values(PANES).filter((p) => chart.getSize(p)).sort().join();
      if (shown !== Object.keys(maxRef.current.heights).sort().join() || !chart.getSize(maxRef.current.id)) restorePanes();
      // Still full screen: the styles just set brought the hidden panels' borders back.
      else chart.setStyles({ separator: { color: "transparent" } });
    }
    (chart as Chart & { adjustPaneViewport?(h: boolean, w: boolean, u: boolean, y: boolean, f?: boolean): void }).adjustPaneViewport?.(false, true, true, true, true);
    // TradingView-style price scales: every other step in bold (once the panels are laid out).
    const box = boxRef.current;
    const ink = AXIS_INK[theme];
    raf = requestAnimationFrame(() => {
      if (!box) return;
      boldEveryOtherPrice(chart, box, ["candle_pane", PANES.rs, PANES.dvrs, PANES.rsi, PANES.vol, PANES.sqz, PANES.tight], () => ink, () => chart.getDataList().at(-1)?.close);
      chart.resize();
    });
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(raf);
    };
  }, [payload, theme, compact, prefs, extend, cursorMode]);

  // Demonstration cursor, for showing someone the chart.
  const demoRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const box = boxRef.current;
    const cv = demoRef.current;
    if (cursorMode !== "demo" || !box || !cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    // A big see-through yellow circle that follows the pointer, to point things out.
    let at: { x: number; y: number } | null = null;
    let raf = 0;
    const size = () => {
      const r = box.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      cv.width = r.width * dpr;
      cv.height = r.height * dpr;
      cv.style.width = `${r.width}px`;
      cv.style.height = `${r.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    const draw = () => {
      raf = 0;
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (!at) return;
      ctx.fillStyle = "rgba(255, 214, 0, 0.32)";
      ctx.strokeStyle = "rgba(255, 193, 7, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(at.x, at.y, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    };
    const onMove = (e: PointerEvent) => {
      const r = box.getBoundingClientRect();
      at = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (!raf) raf = requestAnimationFrame(draw);
    };
    const onLeave = () => {
      at = null;
      if (!raf) raf = requestAnimationFrame(draw);
    };
    box.addEventListener("pointerleave", onLeave);
    box.addEventListener("pointermove", onMove);
    window.addEventListener("resize", size);
    return () => {
      box.removeEventListener("pointermove", onMove);
      box.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", size);
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, cv.width, cv.height);
    };
  }, [cursorMode]);

  // ── Older years: scrolling back to the first candle loads the stock's whole history once (the
  //    chart opens on about three years). The view stays where it is; the earlier candles appear
  //    on the left with their signals and indicators. ──
  const fullKey = useRef<string | null>(null);
  const keepView = useRef<{ to: number; added: number } | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    let busy = false;
    const check = () => {
      const p = payloadRef.current;
      const key = `${p.exchange}:${p.symbol}:${p.tf}`;
      if (busy || replayFull.current || p.history !== "more" || fullKey.current === key) return;
      if (chart.getVisibleRange().from > 2) return;
      busy = true;
      setLoadingOlder(true);
      startTransition(async () => {
        const res = await chartData(p.exchange, p.symbol, p.tf, true, prefsRef.current.rsBench).catch(staleOrNull);
        busy = false;
        setLoadingOlder(false);
        const now = payloadRef.current;
        if (`${now.exchange}:${now.symbol}:${now.tf}` !== key) return;
        fullKey.current = key;
        if (res?.ok && res.payload.candles.time.length > now.candles.time.length) {
          // The candles on screen stay on screen: their places move right by the bars added.
          const vr = chart.getVisibleRange();
          keepView.current = { to: vr.realTo, added: res.payload.candles.time.length - now.candles.time.length };
          setPayload(res.payload);
          toast(`Loaded ${symbolYears(res.payload)} of ${p.symbol} history`);
        } else setPayload({ ...now, history: "all" });
      });
    };
    chart.subscribeAction(ActionType.OnVisibleRangeChange, check);
    return () => chart.unsubscribeAction(ActionType.OnVisibleRangeChange, check);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Markets: the forming candle moves live, straight from Binance's public stream in this browser (no
  // server, no storage). When a candle closes, the server works out the indicators again (its answer is
  // shared and cached for a minute); prices seen here since then are laid over its candles.
  useEffect(() => {
    if (!market) return;
    const pair = MARKET_PAIRS[symbol];
    const interval = BINANCE_INTERVAL[tf];
    const liveBars = new Map<number, [number, number, number, number, number]>();
    let ws: WebSocket | null = null;
    let stopped = false;
    let retry = 0;
    let fetching = false;
    const refetch = () => {
      if (fetching || document.hidden || replayFull.current) return;
      fetching = true;
      const key = `${exchange}:${symbol}:${tf}`;
      void chartData(exchange, symbol, tf).catch(staleOrNull).then((res) => {
        fetching = false;
        const chart = chartRef.current;
        const now = payloadRef.current;
        if (!res?.ok || !chart || `${now.exchange}:${now.symbol}:${now.tf}` !== key) return;
        const next = overlayLive(res.payload, liveBars);
        // Stay where the member is looking: at the latest candle, or on the same candles further back.
        const vr = chart.getVisibleRange();
        const atEnd = vr.realTo >= now.candles.time.length - 1;
        const oldLast = now.candles.time[now.candles.time.length - 1];
        const shift = next.candles.time.indexOf(oldLast) - (now.candles.time.length - 1);
        if (!atEnd) keepView.current = { to: vr.realTo, added: shift };
        setPayload(next);
      });
    };
    const connect = () => {
      if (!pair || !interval) return;
      ws = new WebSocket(`${MARKET_STREAM}/${pair.toLowerCase()}@kline_${interval}`);
      ws.onmessage = (e) => {
        let k: { t: number; o: string; h: string; l: string; c: string; v: string } | undefined;
        try {
          k = JSON.parse(String(e.data)).k;
        } catch {
          return;
        }
        if (!k) return;
        const bar: [number, number, number, number, number] = [Number(k.o), Number(k.h), Number(k.l), Number(k.c), Number(k.v)];
        liveBars.set(k.t, bar);
        for (const t of liveBars.keys()) if (liveBars.size > 3 && t < k.t) liveBars.delete(t);
        const p = payloadRef.current;
        const c = p.candles;
        const n = c.time.length;
        if (!n || p.exchange !== "MKT" || p.symbol !== symbol || p.tf !== tf || replayFull.current) return;
        if (k.t === c.time[n - 1]) {
          // The forming candle: changed in place and redrawn, nothing else moves.
          [c.open[n - 1], c.high[n - 1], c.low[n - 1], c.close[n - 1], c.volume[n - 1]] = bar;
          if (kind !== "ha") chartRef.current?.updateData({ timestamp: k.t, open: bar[0], high: bar[1], low: bar[2], close: bar[3], volume: bar[4] });
          setLiveTick((x) => x + 1);
        } else if (k.t > c.time[n - 1]) refetch();
      };
      ws.onclose = () => {
        if (!stopped) retry = window.setTimeout(connect, 3000);
      };
    };
    connect();
    // Weekly and monthly (no stream), and a tab that comes back into view: ask again each minute.
    const poll = window.setInterval(() => (!interval ? refetch() : undefined), 60_000);
    const onShow = () => !document.hidden && refetch();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onShow);
      ws?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [market, symbol, tf, kind]);

  // NSE stocks: today's daily candle follows the 15-minute prices between scans, changed in place like the
  // markets above. The indicators stay as the last scan worked them out.
  const livePrice = useLiveOver(demo, exchange, payload.updatedAt);
  useEffect(() => {
    if (!livePrice || tf !== "D" || replayFull.current) return;
    const c = payload.candles;
    const i = c.time.length - 1;
    if (i < 0) return;
    const next = liveCandle({ time: c.time[i], high: c.high[i], low: c.low[i], close: c.close[i] }, livePrice, payload.symbol);
    if (!next) return;
    [c.high[i], c.low[i], c.close[i]] = [next.high, next.low, next.close];
    if (kind !== "ha") chartRef.current?.updateData({ timestamp: c.time[i], open: c.open[i], high: next.high, low: next.low, close: next.close, volume: c.volume[i] });
    setLiveTick((x) => x + 1);
  }, [livePrice, payload, tf, kind]);

  // Drawings follow the member across devices: when this tab comes back into view (or the window
  // gets focus), fetch the saved copy again and show it if another device changed it. Skipped while
  // a change here is still waiting to be saved, or something is being drawn, picked or typed.
  busyRef.current = Boolean(tool || selected || textEdit);
  useEffect(() => {
    let last = 0;
    const sync = () => {
      const chart = chartRef.current;
      if (document.hidden || !chart || !loaded.current) return;
      // A save that failed is tried again first.
      if (unsaved.current && saveTimer.current === null) return flushSave();
      if (savePending() || busyRef.current) return;
      if (Date.now() - last < 3000) return;
      last = Date.now();
      const p = payloadRef.current;
      loadDrawings(demo || p.exchange === "MKT", p.exchange, p.symbol).then(
        (list) => {
          const now = payloadRef.current;
          if (now.exchange !== p.exchange || now.symbol !== p.symbol || savePending() || busyRef.current) return;
          base.current.list = list;
          if (JSON.stringify(list) === JSON.stringify(serialize())) return;
          showDrawings(chart, list);
          clearHistory();
        },
        (e) => console.error("sync drawings:", e),
      );
    };
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    window.addEventListener("online", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
      window.removeEventListener("online", sync);
    };
  }, [clearHistory, demo, flushSave, serialize, showDrawings]);

  // Quiet refresh every 30 minutes (the scan stores new candles a few times a day).
  useEffect(() => {
    // Fresh candles for the stock on screen, swapped in place like a switch (no page rebuild). Only
    // while the tab is being looked at: a tab left open in the background costs nothing, and catches
    // up when it's shown again.
    let last = Date.now();
    const refresh = () => {
      if (document.hidden || replayFull.current || Date.now() - last < REFRESH_MS - 1000) return;
      last = Date.now();
      const p = payloadRef.current;
      startTransition(async () => {
        // Keeps the whole history if it was loaded.
        const res = await chartData(p.exchange, p.symbol, p.tf, fullKey.current === `${p.exchange}:${p.symbol}:${p.tf}`, prefsRef.current.rsBench).catch(staleOrNull);
        const now = payloadRef.current;
        if (res?.ok && now.exchange === p.exchange && now.symbol === p.symbol && now.tf === p.tf) setPayload(res.payload);
      });
    };
    const t = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);

  // ── Drawing tools ──
  const cancelPending = () => {
    const chart = chartRef.current;
    if (pendingId.current && chart) chart.removeOverlay(pendingId.current);
    pendingId.current = null;
  };

  const pickTool = (id: ToolId | null) => {
    const chart = chartRef.current;
    cancelPending();
    setMenu(null);
    setTool(id);
    setEmojiOpen(false);
    // Picking a drawing tool leaves Demonstration for the normal cross.
    if (id) setCursorMode((m) => (m === "demo" ? "cross" : m));
    if (!chart || !id) return;
    if (hidden) {
      chart.overrideOverlay({ groupId: GROUP, visible: true });
      setHidden(false);
    }
    pendingId.current = chart.createOverlay({ ...NO_AXIS_MARKS,
      name: id,
      groupId: GROUP,
      mode: magnet ? OverlayMode.StrongMagnet : OverlayMode.Normal,
      extendData: { ...(id === "lbEmoji" ? { emoji: emojiRef.current } : {}), style: toolStyle(id) },
      styles: overlayStyles(id, toolStyle(id)),
      ...handlers,
    }) as string | null;
  };
  pickToolRef.current = pickTool;
  // The brush stays on after each stroke until another tool, its own button or Escape turns it off.
  const rearmRef = useRef<(t: ToolId) => void>(() => undefined);
  // Only the brush stays on (write again and again); other tools are picked for each drawing.
  rearmRef.current = (t: ToolId) => {
    if (t === "lbBrush") window.setTimeout(() => pickTool(t), 0);
  };
  /** Each tool's last-used look (TradingView keeps them), with the member's settings. */
  const toolStyle = (id: ToolId): DrawStyle => {
    try {
      const all = JSON.parse(readLocal(TOOL_STYLES_KEY) ?? "{}") as Record<string, unknown>;
      return cleanStyle(all[id]) ?? defaultStyle(id);
    } catch {
      return defaultStyle(id);
    }
  };
  const rememberStyle = (id: ToolId, st: DrawStyle) => {
    let all: Record<string, unknown> = {};
    try {
      all = JSON.parse(readLocal(TOOL_STYLES_KEY) ?? "{}") as Record<string, unknown>;
    } catch {
      // start again
    }
    // How wide one text runs is its own, not the next one's.
    const { wrap: _own, ...look } = st;
    all[id] = look;
    writeLocal(TOOL_STYLES_KEY, JSON.stringify(all));
  };
  /** The Emoji tool asks which emoji first. */
  const emojiRef = useRef("🚀");
  const [emojiOpen, setEmojiOpen] = useState(false);
  /** The tool the latest drawing was made with: undo puts it back in hand (until another is chosen). */
  const lastDrawnRef = useRef<ToolId | null>(null);
  const chooseTool = (id: ToolId | null) => {
    lastDrawnRef.current = null;
    if (id === "lbEmoji") {
      cancelPending();
      setTool(null);
      setMenu(null);
      setCursorMode((m) => (m === "demo" ? "cross" : m));
      setEmojiOpen((o) => !o);
      return;
    }
    pickTool(id);
  };

  // ── Drag to draw (TradingView): press, drag and release draws a two-point tool in one go; the
  //    Brush draws freehand. A plain click still starts point-by-point drawing. ──
  const toolRef = useRef<ToolId | null>(null);
  toolRef.current = tool;
  const toolStyleRef = useRef(toolStyle);
  toolStyleRef.current = toolStyle;
  const finishDrawing = useRef<(id: string) => void>(() => undefined);
  /** Shift is down (desktop brush: straight lines). */
  const shiftRef = useRef(false);
  finishDrawing.current = (id: string) => {
    ids.current.add(id);
    chartRef.current?.overrideOverlay({ id, zLevel: ids.current.size });
    pendingId.current = null;
    scheduleSave();
    const name = chartRef.current?.getOverlayById(id)?.name as ToolId | undefined;
    lastDrawnRef.current = name ?? null;
    setSelected(id);
    // The brush stays on, ready for the next stroke at once; other tools are done.
    // (Armed once the release has gone through the chart, or the release itself would place it.)
    if (name === "lbBrush") window.setTimeout(() => pickTool("lbBrush"), 0);
    else setTool(null);
  };
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    let drag: {
      x0: number;
      y0: number;
      overlay: string | null;
      pts: { x: number; y: number }[];
      /** Brush: where the stroke's anchor sits (pane x) and the bar width then. */
      ax?: number;
      bar?: number;
      path?: number[];
    } | null = null;
    const local = (cx: number, cy: number) => {
      const r = box.getBoundingClientRect();
      return { x: cx - r.left, y: cy - r.top };
    };
    const toPoint = (p: { x: number; y: number }) => {
      const chart = chartRef.current;
      const main = chart?.getSize("candle_pane", DomPosition.Main);
      if (!chart || !main) return null;
      const [pt] = chart.convertFromPixel([{ x: p.x - main.left, y: p.y - main.top }], { paneId: "candle_pane" }) as { dataIndex?: number; timestamp?: number; value?: number }[];
      if (!pt || typeof pt.value !== "number") return null;
      return typeof pt.timestamp === "number" ? { timestamp: pt.timestamp, value: pt.value } : { dataIndex: pt.dataIndex, value: pt.value };
    };
    const inCandles = (p: { x: number; y: number }) => {
      const m = chartRef.current?.getSize("candle_pane", DomPosition.Main);
      return Boolean(m) && p.x >= m!.left && p.x <= m!.left + m!.width && p.y >= m!.top && p.y <= m!.top + m!.height;
    };
    const start = (cx: number, cy: number) => {
      const t = toolRef.current;
      if (!t || !DRAG_TOOLS.has(t)) return false;
      const p = local(cx, cy);
      if (!inCandles(p)) return false;
      drag = { x0: p.x, y0: p.y, overlay: null, pts: [p] };
      return true;
    };
    const move = (cx: number, cy: number) => {
      const chart = chartRef.current;
      const t = toolRef.current;
      if (!drag || !chart || !t) return false;
      const p = local(cx, cy);
      if (t === "lbBrush") return brushMove(chart, p);
      if (!drag.overlay) {
        if (Math.hypot(p.x - drag.x0, p.y - drag.y0) < 6) return false;
        // A real drag: draw it ourselves (the chart would otherwise scroll).
        if (pendingId.current) chart.removeOverlay(pendingId.current);
        pendingId.current = null;
        const a = toPoint({ x: drag.x0, y: drag.y0 });
        const b = toPoint(p);
        if (!a || !b) return false;
        const st = toolStyleRef.current(t);
        drag.overlay = chart.createOverlay({ ...NO_AXIS_MARKS, name: t, groupId: GROUP, points: [a, b], extendData: { style: st }, styles: overlayStyles(t, st), ...handlers }) as string | null;
      } else {
        const a = toPoint({ x: drag.x0, y: drag.y0 });
        const b = toPoint(p);
        if (a && b) chart.overrideOverlay({ id: drag.overlay!, points: [a, b] });
      }
      return true;
    };
    // The brush follows the pen exactly: every pixel of movement, kept to fractions of a bar (no
    // snapping to candles), and drawn as a smooth curve.
    const brushMove = (chart: Chart, p: { x: number; y: number }) => {
      if (!drag) return false;
      const main = chart.getSize("candle_pane", DomPosition.Main);
      if (!main) return false;
      if (!drag.overlay) {
        if (Math.hypot(p.x - drag.x0, p.y - drag.y0) < 2) return true;
        if (pendingId.current) chart.removeOverlay(pendingId.current);
        pendingId.current = null;
        const a = toPoint({ x: drag.x0, y: drag.y0 });
        if (!a) return false;
        const ax = (chart.convertToPixel(a, { paneId: "candle_pane" }) as { x?: number }).x;
        if (typeof ax !== "number") return false;
        drag.ax = ax;
        drag.bar = chart.getBarSpace();
        drag.path = [];
        const st = toolStyleRef.current("lbBrush");
        drag.overlay = chart.createOverlay({ ...NO_AXIS_MARKS, name: "lbBrush", groupId: GROUP, points: [a], extendData: { style: st, path: [] }, styles: overlayStyles("lbBrush", st), ...handlers }) as string | null;
        if (!drag.overlay) return false;
        addBrushPoint(chart, { x: drag.x0, y: drag.y0 }, main);
      }
      // Shift held (desktop): a straight line from where the stroke began, as on TradingView; close to
      // level it goes exactly sideways, close to upright exactly up or down.
      if (shiftRef.current) {
        const dx = p.x - drag.x0;
        const dy = p.y - drag.y0;
        const ang = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI);
        const q = ang < 12 || ang > 168 ? { x: p.x, y: drag.y0 } : Math.abs(ang - 90) < 12 ? { x: drag.x0, y: p.y } : p;
        drag.path = [];
        drag.pts = [{ x: drag.x0, y: drag.y0 }, q];
        addBrushPoint(chart, { x: drag.x0, y: drag.y0 }, main);
        addBrushPoint(chart, q, main);
        const o = chart.getOverlayById(drag.overlay);
        chart.overrideOverlay({ id: drag.overlay, extendData: { ...(o?.extendData as object), path: [...drag.path] } });
        return true;
      }
      const last = drag.pts[drag.pts.length - 1];
      if (Math.hypot(p.x - last.x, p.y - last.y) < 1 || drag.path!.length >= MAX_PATH) return true;
      drag.pts.push(p);
      addBrushPoint(chart, p, main);
      const o = chart.getOverlayById(drag.overlay);
      chart.overrideOverlay({ id: drag.overlay, extendData: { ...(o?.extendData as object), path: [...drag.path!] } });
      return true;
    };
    const addBrushPoint = (chart: Chart, p: { x: number; y: number }, main: { left: number; top: number }) => {
      if (!drag?.path) return;
      const [pt] = chart.convertFromPixel([{ x: p.x - main.left, y: p.y - main.top }], { paneId: "candle_pane" }) as { value?: number }[];
      if (typeof pt?.value !== "number") return;
      drag.path.push(Math.round(((p.x - main.left - drag.ax!) / drag.bar!) * 1000) / 1000, Number(pt.value.toPrecision(7)));
    };
    const end = () => {
      const d = drag;
      drag = null;
      if (!d?.overlay) return false;
      finishDrawing.current(d.overlay);
      return true;
    };
    let downAt: { x: number; y: number } | null = null;
    const onDown = (e: MouseEvent) => {
      downAt = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
      if (e.button === 0) start(e.clientX, e.clientY);
    };
    // A plain click on empty chart (no drawing under it) puts the selected drawing down and hides its
    // bar. KLineCharts only says so for a drawing it picked itself, not one just drawn.
    const deselectOnEmpty = (e: MouseEvent) => {
      const d = downAt;
      downAt = null;
      if (!d || toolRef.current || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) return;
      if ((e.target as HTMLElement | null)?.closest?.(".db, textarea")) return;
      window.setTimeout(() => {
        const chart = chartRef.current as unknown as { getChartStore?(): { getOverlayStore(): { getClickInstanceInfo(): { instance: unknown } } } } | null;
        if (!chart?.getChartStore?.().getOverlayStore().getClickInstanceInfo().instance) setSelected(null);
      }, 0);
    };
    const onMove = (e: MouseEvent) => {
      shiftRef.current = e.shiftKey;
      if (drag && move(e.clientX, e.clientY)) e.stopPropagation();
    };
    // The release goes through: KLineCharts must see its button come up.
    const onUp = (e: MouseEvent) => {
      end();
      deselectOnEmpty(e);
    };
    const onTStart = (e: TouchEvent) => {
      if (e.touches.length === 1) start(e.touches[0].clientX, e.touches[0].clientY);
    };
    const onTMove = (e: TouchEvent) => {
      if (drag && e.touches.length === 1 && move(e.touches[0].clientX, e.touches[0].clientY)) {
        e.stopPropagation();
        e.preventDefault();
      }
    };
    const onTEnd = () => {
      end();
    };
    box.addEventListener("mousedown", onDown, true);
    window.addEventListener("mousemove", onMove, true);
    window.addEventListener("mouseup", onUp, true);
    box.addEventListener("touchstart", onTStart, { capture: true, passive: true });
    box.addEventListener("touchmove", onTMove, { capture: true, passive: false });
    box.addEventListener("touchend", onTEnd, true);
    return () => {
      box.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("mousemove", onMove, true);
      window.removeEventListener("mouseup", onUp, true);
      box.removeEventListener("touchstart", onTStart, true);
      box.removeEventListener("touchmove", onTMove, true);
      box.removeEventListener("touchend", onTEnd, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rectangle handles (TradingView's): press on one of the 8 squares of the selected rectangle and drag.
  // Corners move both sides that meet there; the left / right handles only the width; the top / bottom
  // handles only the height. The press is taken before KLineCharts sees it (it would move the whole box).
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    type Pt = { x: number; y: number };
    type Geo =
      | { kind: "rect"; a: Pt; b: Pt; handles: Pt[] }
      | { kind: "brush"; a: Pt; b: Pt; handles: Pt[]; pts: Pt[]; anchor: Pt }
      | { kind: "circle"; c: Pt; r: number; handles: Pt[] }
      | { kind: "emoji"; c: Pt; size: number; handles: Pt[] }
      | { kind: "channel"; pts: Pt[]; handles: Pt[] }
      | { kind: "text"; left: number; pad: number; handles: Pt[] }
      | { kind: "points"; handles: Pt[] };
    let rs: { id: string; handle: number; g: Geo } | null = null;
    const main = () => chartRef.current?.getSize("candle_pane", DomPosition.Main) ?? null;
    const local = (cx: number, cy: number) => {
      const r = box.getBoundingClientRect();
      return { x: cx - r.left, y: cy - r.top };
    };
    const toPx = (pt: unknown): Pt | null => {
      const chart = chartRef.current;
      const m = main();
      if (!chart || !m) return null;
      const q = chart.convertToPixel(pt as never, { paneId: "candle_pane" }) as { x?: number; y?: number };
      return typeof q.x === "number" && typeof q.y === "number" ? { x: q.x + m.left, y: q.y + m.top } : null;
    };
    /** A point (bar + price) for a place on screen, and how far past that bar it sits (in bars). */
    const fromPx = (p: Pt) => {
      const chart = chartRef.current;
      const m = main();
      if (!chart || !m) return null;
      const [q] = chart.convertFromPixel([{ x: p.x - m.left, y: p.y - m.top }], { paneId: "candle_pane" }) as { timestamp?: number; dataIndex?: number; value?: number }[];
      if (!q || typeof q.value !== "number") return null;
      const point = typeof q.timestamp === "number" ? { timestamp: q.timestamp, value: q.value } : { dataIndex: q.dataIndex, value: q.value };
      const at = toPx(point);
      return { point, fx: at ? Math.round(((p.x - at.x) / chart.getBarSpace()) * 1000) / 1000 : 0 };
    };
    // Where the selected drawing's handles are on screen.
    const geo = (id: string): Geo | null => {
      const chart = chartRef.current;
      const o = chart?.getOverlayById(id);
      if (!chart || !o || o.lock || !o.points[0]) return null;
      const ext = (o.extendData ?? {}) as { fx?: number; fxs?: number[]; style?: DrawStyle; path?: number[] };
      const bar = chart.getBarSpace();
      const pts = o.points.map(toPx);
      if (pts.some((q) => !q)) return null;
      const P = pts as Pt[];
      if (o.name === "rect" && P.length >= 2) {
        const e = P.map((q, k) => ({ x: q.x + (Number(ext.fxs?.[k]) || 0) * bar, y: q.y }));
        const [a, b] = bboxOf(e);
        return { kind: "rect", a, b, handles: rectHandles(a, b) };
      }
      if (o.name === "circle" && P.length >= 2) {
        const r = Math.hypot(P[1].x - P[0].x, P[1].y - P[0].y);
        return { kind: "circle", c: P[0], r, handles: circleHandles(P[0], r) };
      }
      if (o.name === "parallelStraightLine" && P.length >= 3) return { kind: "channel", pts: P, handles: channelHandles(P) };
      if (o.name === "lbEmoji") {
        const c = { x: P[0].x + (Number(ext.fx) || 0) * bar, y: P[0].y };
        const size = ext.style?.size ?? 28;
        return { kind: "emoji", c, size, handles: emojiCorners(c, size) };
      }
      if (o.name === "lbBrush" && ext.path && ext.path.length >= 4) {
        const m = main();
        if (!m) return null;
        const bp: Pt[] = [];
        for (let k = 0; k + 1 < ext.path.length; k += 2) {
          const y = chart.convertToPixel([{ value: ext.path[k + 1] }] as never, { paneId: "candle_pane" }) as { y?: number }[];
          if (typeof y[0]?.y !== "number") return null;
          bp.push({ x: P[0].x + ext.path[k] * bar, y: y[0].y + m.top });
        }
        const [a, b] = bboxOf(smoothPath(bp));
        return { kind: "brush", a, b, handles: rectHandles(a, b), pts: bp, anchor: P[0] };
      }
      if (o.name === "lbText") {
        const { text } = ext as { text?: string };
        if (!text) return null;
        const at = { x: P[0].x + (Number(ext.fx) || 0) * bar, y: P[0].y };
        const st = ext.style ?? defaultStyle("lbText");
        return { kind: "text", left: at.x + 2, pad: hasChip(st) ? PAD_X : 4, handles: [textHandle(at, text, st)] };
      }
      if (o.name === "lbAvwap" || o.name === "lbAvp") return null;
      // Lines and the rest: KLineCharts' own round handles at each point.
      return { kind: "points", handles: P };
    };
    const hit = (g: Geo, p: Pt) => {
      // Fingers get a wider invisible area around each handle than the mouse does.
      const touch = matchMedia("(pointer: coarse)").matches ? 22 : 7;
      // A short text stays easy to drag: only its right end sets the width.
      if (g.kind === "text") return p.x >= g.handles[0].x - 7 && p.x <= g.handles[0].x + touch && Math.abs(g.handles[0].y - p.y) <= touch ? 0 : -1;
      return g.handles.findIndex((h) => Math.abs(h.x - p.x) <= touch && Math.abs(h.y - p.y) <= touch);
    };
    // The mouse pointer over a handle: arrows that show which way it resizes.
    const BOX_CURSOR = ["nwse-resize", "nesw-resize", "nesw-resize", "nwse-resize", "ew-resize", "ew-resize", "ns-resize", "ns-resize"];
    const cursorFor = (g: Geo, k: number) => (g.kind === "rect" || g.kind === "brush" ? BOX_CURSOR[k] : g.kind === "emoji" ? BOX_CURSOR[k] : g.kind === "circle" ? (k < 2 ? "ew-resize" : "ns-resize") : g.kind === "text" ? "ew-resize" : g.kind === "channel" && k > 3 ? "ns-resize" : "move");
    const hover = (cx: number, cy: number) => {
      const id = selectedRef.current;
      const g = id && !toolRef.current ? geo(id) : null;
      const k = g ? hit(g, local(cx, cy)) : -1;
      // The time scale along the bottom drags sideways: left-right arrows over it (desktop).
      const xa = chartRef.current?.getSize("x_axis_pane", DomPosition.Root);
      const lp = local(cx, cy);
      const onTime = !toolRef.current && xa && lp.y >= xa.top && lp.y <= xa.top + xa.height && lp.x >= xa.left && lp.x <= xa.left + xa.width;
      // Each panel's price scale drags up and down: up-down arrows over it.
      const ch = chartRef.current;
      const onScale =
        !toolRef.current &&
        !!ch &&
        paneIds(ch).some((id) => {
          const ya = ch.getSize(id, DomPosition.YAxis);
          return !!ya && ya.height > 1 && lp.x >= ya.left && lp.x <= ya.left + ya.width && lp.y >= ya.top && lp.y <= ya.top + ya.height;
        });
      const want = g && k >= 0 ? cursorFor(g, k) : onTime ? "ew-resize" : onScale ? "ns-resize" : "";
      if ((box.dataset.handleCursor ?? "") !== want) {
        if (want) box.dataset.handleCursor = want;
        else delete box.dataset.handleCursor;
      }
    };
    const start = (cx: number, cy: number) => {
      const id = selectedRef.current;
      if (!id || toolRef.current) return false;
      const g = geo(id);
      // Points of lines are dragged by KLineCharts itself.
      if (!g || g.kind === "points") return false;
      const handle = hit(g, local(cx, cy));
      if (handle < 0) return false;
      rs = { id, handle, g };
      return true;
    };
    /** The new box for a box handle dragged to p; Shift keeps the box's shape (corners only). */
    const newBox = (a: Pt, b: Pt, handle: number, p: Pt, keep: boolean): [Pt, Pt] => {
      // handles: 0 top-left, 1 top-right, 2 bottom-left, 3 bottom-right, 4 left, 5 right, 6 top, 7 bottom
      const left = [0, 2, 4].includes(handle), right = [1, 3, 5].includes(handle);
      const top = [0, 1, 6].includes(handle), bottom = [2, 3, 7].includes(handle);
      let na = { x: left ? p.x : a.x, y: top ? p.y : a.y };
      let nb = { x: right ? p.x : b.x, y: bottom ? p.y : b.y };
      if (keep && handle < 4 && b.x - a.x > 0 && b.y - a.y > 0) {
        const ratio = (b.y - a.y) / (b.x - a.x);
        const w = Math.max(Math.abs(nb.x - na.x), Math.abs(nb.y - na.y) / ratio);
        const h = w * ratio;
        // The corner opposite the handle stays put.
        const fx = left ? b.x : a.x, fy = top ? b.y : a.y;
        const sx = left ? -1 : 1, sy = top ? -1 : 1;
        const ox = fx + sx * w, oy = fy + sy * h;
        na = { x: Math.min(fx, ox), y: Math.min(fy, oy) };
        nb = { x: Math.max(fx, ox), y: Math.max(fy, oy) };
      }
      return [na, nb];
    };
    const move = (cx: number, cy: number, keep: boolean) => {
      const chart = chartRef.current;
      const m = main();
      if (!rs || !chart || !m) return;
      const p = local(cx, cy);
      const { g } = rs;
      const o = chart.getOverlayById(rs.id);
      if (!o) return;
      const ext = (o.extendData ?? {}) as { style?: DrawStyle };
      if (g.kind === "emoji") {
        // Resized about its centre, the same on every side (an emoji keeps its shape).
        const size = emojiSizeFor(Math.max(Math.abs(p.x - g.c.x), Math.abs(p.y - g.c.y)));
        const st = { ...(ext.style ?? defaultStyle("lbEmoji")), size };
        chart.overrideOverlay({ id: rs.id, styles: overlayStyles("lbEmoji", st), extendData: { ...ext, style: st } });
        return;
      }
      if (g.kind === "text") {
        // The lines break to fit the width it's dragged to.
        const st = { ...(ext.style ?? defaultStyle("lbText")), wrap: Math.max(MIN_WRAP, Math.round(p.x - 2 - g.pad - g.left)) };
        chart.overrideOverlay({ id: rs.id, extendData: { ...ext, style: st } });
        setSelInfo((s) => (s ? { ...s, style: st } : s));
        return;
      }
      if (g.kind === "channel") {
        let to = p;
        // An end sits on a bar, as when drawn; with the magnet on, at that candle's nearest price.
        const on = rs.handle < 4 ? fromPx(p) : null;
        if (on) {
          const bar = magnetRef.current ? chart.getDataList().find((d) => d.timestamp === on.point.timestamp) : undefined;
          const value = bar ? [bar.open, bar.high, bar.low, bar.close].reduce((n, v) => (Math.abs(v - on.point.value) < Math.abs(n - on.point.value) ? v : n)) : on.point.value;
          to = toPx({ ...on.point, value }) ?? p;
        }
        // A point that isn't moving keeps its exact price (going through pixels would shift it a hair).
        const next = dragChannel(g.pts, rs.handle, to).map((q, k) => (Math.hypot(q.x - g.pts[k].x, q.y - g.pts[k].y) < 0.01 ? o.points[k] : fromPx(q)?.point));
        if (next.some((q) => !q)) return;
        chart.overrideOverlay({ id: rs.id, points: next as typeof o.points });
        return;
      }
      if (g.kind === "circle") {
        // Only the ring changes: the second point sits straight above the centre, so the radius
        // follows the mouse exactly (a price, never snapped to a bar).
        const r = Math.max(3, Math.hypot(p.x - g.c.x, p.y - g.c.y));
        const [q] = chart.convertFromPixel([{ x: 0, y: g.c.y - r - m.top }], { paneId: "candle_pane" }) as { value?: number }[];
        if (typeof q?.value !== "number") return;
        chart.overrideOverlay({ id: rs.id, points: [o.points[0], { ...o.points[0], value: q.value }] });
        return;
      }
      if (g.kind === "rect") {
        const [a, b] = newBox(g.a, g.b, rs.handle, p, keep);
        const ca = fromPx(a), cb = fromPx(b);
        if (!ca || !cb) return;
        chart.overrideOverlay({ id: rs.id, points: [ca.point, cb.point], extendData: { ...ext, fxs: [ca.fx, cb.fx] } });
        return;
      }
      if (g.kind === "brush") {
        // Every point of the stroke stretches with its box; it stays anchored where it was drawn.
        const [a, b] = newBox(g.a, g.b, rs.handle, p, keep);
        const sx = g.b.x - g.a.x ? (b.x - a.x) / (g.b.x - g.a.x) : 1;
        const sy = g.b.y - g.a.y ? (b.y - a.y) / (g.b.y - g.a.y) : 1;
        const bar = chart.getBarSpace();
        const path: number[] = [];
        for (const q of g.pts) {
          const x = a.x + (q.x - g.a.x) * sx;
          const y = a.y + (q.y - g.a.y) * sy;
          const [v] = chart.convertFromPixel([{ x: 0, y: y - m.top }], { paneId: "candle_pane" }) as { value?: number }[];
          if (typeof v?.value !== "number") return;
          path.push(Math.round(((x - g.anchor.x) / bar) * 1000) / 1000, v.value);
        }
        chart.overrideOverlay({ id: rs.id, extendData: { ...ext, path } });
      }
    };
    const end = () => {
      if (!rs) return false;
      rs = null;
      scheduleSave();
      return true;
    };
    const onDown = (e: MouseEvent) => {
      if (e.button === 0 && start(e.clientX, e.clientY)) {
        e.stopPropagation();
        e.preventDefault();
      }
    };
    const onMove = (e: MouseEvent) => {
      if (rs) {
        move(e.clientX, e.clientY, e.shiftKey);
        e.stopPropagation();
      } else if (e.buttons === 0) hover(e.clientX, e.clientY);
    };
    const onUp = (e: MouseEvent) => {
      if (end()) e.stopPropagation();
    };
    const onTStart = (e: TouchEvent) => {
      if (e.touches.length === 1 && start(e.touches[0].clientX, e.touches[0].clientY)) e.stopPropagation();
    };
    const onTMove = (e: TouchEvent) => {
      if (rs && e.touches.length === 1) {
        move(e.touches[0].clientX, e.touches[0].clientY, false);
        e.stopPropagation();
        e.preventDefault();
      }
    };
    const onTEnd = (e: TouchEvent) => {
      if (end()) e.stopPropagation();
    };
    box.addEventListener("mousedown", onDown, true);
    window.addEventListener("mousemove", onMove, true);
    window.addEventListener("mouseup", onUp, true);
    box.addEventListener("touchstart", onTStart, { capture: true, passive: true });
    box.addEventListener("touchmove", onTMove, { capture: true, passive: false });
    box.addEventListener("touchend", onTEnd, true);
    return () => {
      box.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("mousemove", onMove, true);
      window.removeEventListener("mouseup", onUp, true);
      box.removeEventListener("touchstart", onTStart, true);
      box.removeEventListener("touchmove", onTMove, true);
      box.removeEventListener("touchend", onTEnd, true);
    };
  }, [scheduleSave]);

  const removeSelected = useCallback(() => {
    const chart = chartRef.current;
    if (chart && selected) {
      chart.removeOverlay(selected);
      toast("Drawing deleted", { action: { label: "Undo", run: () => undoRef.current() } });
    }
    setSelected(null);
  }, [selected]);
  const undoRef = useRef<() => void>(() => undefined);

  const clearAll = () => {
    const chart = chartRef.current;
    if (!confirmClear) {
      setConfirmClear(true);
      window.setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    setConfirmClear(false);
    cancelPending();
    if (!chart) return;
    const list = [...ids.current];
    ids.current.clear();
    for (const id of list) chart.removeOverlay(id);
    scheduleSave();
    if (list.length) toast(`Cleared ${list.length} drawing${list.length === 1 ? "" : "s"} on ${payloadRef.current.symbol}`, { action: { label: "Undo", run: () => undoRef.current() } });
  };

  /** Puts the drawings back to a snapshot (undo / redo). */
  const applySnapshot = (list: SavedDrawing[]) => {
    const chart = chartRef.current;
    if (!chart) return;
    cancelPending();
    setTool(null);
    const old = [...ids.current];
    ids.current.clear();
    for (const id of old) chart.removeOverlay(id);
    unplaced.current = [];
    restore(chart, list);
    snap.current = list;
    setSelected(null);
    setHistoryTick((n) => n + 1);
    scheduleSave(false);
  };
  undoRef.current = () => undo();
  const undo = () => {
    const prev = undoStack.current.at(-1);
    if (!prev || !snap.current) return;
    // The tool in hand (or the one the undone drawing was made with) stays selected after undo.
    const keep = toolRef.current ?? lastDrawnRef.current;
    undoStack.current = undoStack.current.slice(0, -1);
    redoStack.current = [...redoStack.current, snap.current];
    applySnapshot(prev);
    if (keep && keep !== "lbEmoji") window.setTimeout(() => pickTool(keep), 0);
  };
  const redo = () => {
    const next = redoStack.current.at(-1);
    if (!next || !snap.current) return;
    redoStack.current = redoStack.current.slice(0, -1);
    undoStack.current = [...undoStack.current, snap.current];
    applySnapshot(next);
  };
  const canUndo = undoStack.current.length > 0;
  const canRedo = redoStack.current.length > 0;

  const toggleHidden = () => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.overrideOverlay({ groupId: GROUP, visible: hidden });
    // Shown again: drawings hidden one by one in the Object tree stay hidden.
    if (hidden) for (const id of ids.current) if ((chart.getOverlayById(id)?.extendData as { hidden?: boolean } | null)?.hidden) chart.overrideOverlay({ id, visible: false });
    setHidden(!hidden);
  };

  // ── Object tree → Drawings: this stock's drawings, top (drawn last) first ──
  const drawingRows = (() => {
    const chart = chartRef.current;
    if (!chart) return [];
    const rows: DrawingRow[] = [];
    for (const id of ids.current) {
      const o = chart.getOverlayById(id);
      if (!o) continue;
      const ext = (o.extendData ?? {}) as { text?: string; emoji?: string; hidden?: boolean };
      const tool = ALL_TOOLS.find((t) => t.id === o.name);
      const extra = ext.text ? `: ${ext.text.split("\n")[0].slice(0, 30)}` : o.name === "lbEmoji" && ext.emoji ? ` ${ext.emoji}` : "";
      rows.push({ id, tool: o.name as ToolId, label: `${tool?.label ?? o.name}${extra}`, hidden: Boolean(ext.hidden), locked: Boolean(o.lock), selected: selected === id });
    }
    return rows.reverse();
  })();
  const drawingAction = (action: "select" | "toggle" | "delete" | "lock", id: string) => {
    const chart = chartRef.current;
    const o = chart?.getOverlayById(id);
    if (!chart || !o) return;
    const ext = (o.extendData ?? {}) as { hidden?: boolean };
    if (action === "delete") {
      chart.removeOverlay(id);
      toast("Drawing deleted", { action: { label: "Undo", run: () => undoRef.current() } });
      return;
    }
    if (action === "lock") chart.overrideOverlay({ id, lock: !o.lock });
    if (action === "toggle") {
      chart.overrideOverlay({ id, visible: ext.hidden === true && !hidden, extendData: { ...ext, hidden: !ext.hidden } });
      if (!ext.hidden && selected === id) setSelected(null);
    }
    if (action === "select") {
      if (ext.hidden) return;
      if (selected && selected !== id) chart.overrideOverlay({ id: selected, extendData: { ...((chart.getOverlayById(selected)?.extendData as object | null) ?? {}), handles: false } });
      if (BOXED.has(o.name)) chart.overrideOverlay({ id, extendData: { ...ext, handles: true } });
      setSelected(id);
      return;
    }
    scheduleSave();
  };
  /** New order, top first: later in the list draws on top, and that order is saved. */
  const reorderDrawings = (topFirst: string[]) => {
    const chart = chartRef.current;
    if (!chart) return;
    const bottomFirst = [...topFirst].reverse().filter((id) => ids.current.has(id));
    ids.current = new Set([...bottomFirst, ...[...ids.current].filter((id) => !bottomFirst.includes(id))]);
    [...ids.current].forEach((id, k) => chart.overrideOverlay({ id, zLevel: k + 1 }));
    scheduleSave();
  };

  const toggleMagnet = () => {
    const next = !magnet;
    setMagnet(next);
    chartRef.current?.overrideOverlay({ groupId: GROUP, mode: next ? OverlayMode.StrongMagnet : OverlayMode.Normal });
  };

  // TradingView's closed hand while the chart is pressed and dragged (not while drawing or on a drawing).
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button === 0 && !toolRef.current) box.setAttribute("data-grab", "");
    };
    const up = () => box.removeAttribute("data-grab");
    box.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    return () => {
      box.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
    };
  }, []);

  // Drop-down menus (Indicators, Snapshot…) close on a click anywhere else, as on TradingView.
  useEffect(() => {
    if (!menu || !DROPDOWNS.has(menu)) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      // Inside the menu or its button, or a panel it opened (settings drawer, colour picker): stays.
      if (t?.closest(".ct-menu-wrap, .ct-sheet, .sd-back, .cp-pop, .ct-toolmenu")) return;
      setMenu(null);
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
  }, [menu]);

  // Android's Back closes the open search, menu or list instead of leaving the chart (CloseWatcher:
  // Chrome on Android and the app; elsewhere Back works as before).
  const menuOpen = menu !== null;
  useEffect(() => {
    const Watcher = (window as Window & { CloseWatcher?: new () => { onclose: (() => void) | null; destroy: () => void } }).CloseWatcher;
    if (!menuOpen || !Watcher) return;
    const w = new Watcher();
    w.onclose = () => setMenu(null);
    return () => w.destroy();
  }, [menuOpen]);

  // Keyboard: a letter picks a drawing tool, Delete removes the selected drawing, Escape drops the tool.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, [contenteditable='true']")) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }
      // Replay keys, as on TradingView: Shift+→ one bar forward, Shift+↓ play / pause, Escape ends.
      const r = replayRef.current;
      if (r && e.key === "Escape") {
        e.preventDefault();
        endReplay();
        return;
      }
      if (r?.phase === "on" && e.shiftKey && e.key === "ArrowRight") {
        e.preventDefault();
        if (!r.playing) replayTo(r.at + 1, false);
        return;
      }
      if (r?.phase === "on" && e.shiftKey && e.key === "ArrowDown") {
        e.preventDefault();
        setReplay({ ...r, playing: !r.playing });
        return;
      }
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !mod && !e.altKey && !e.shiftKey) {
        // Up / down: the previous or next stock in the open side panel (else the list it came from).
        const src = sidePanel && !compact && panelList.current?.items.length ? panelList.current : list ? { name: list.name, items: list.items } : null;
        if (src && src.items.length) {
          e.preventDefault();
          const k = src.items.findIndex((i) => i.exchange === payload.exchange && i.symbol === payload.symbol);
          const next = k < 0 ? 0 : Math.max(0, Math.min(src.items.length - 1, k + (e.key === "ArrowDown" ? 1 : -1)));
          if (next !== k) goFromList(src.items[next], src.name, src.items);
        }
        return;
      }
      // One letter picks a drawing tool (L, H, R, O, B; see MAIN_TOOLS), and again puts it down. Not under an open window.
      const wanted = !mod && !e.altKey && !e.shiftKey && !e.repeat ? MAIN_TOOLS.find((t) => t.key?.toLowerCase() === e.key.toLowerCase()) : undefined;
      if (wanted) {
        const covered = [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')].some((d) => d.offsetParent !== null || d.getClientRects().length > 0);
        if (covered || el?.closest("select") || (wanted.pro && !proReady)) return;
        e.preventDefault();
        chooseTool(tool === wanted.id ? null : wanted.id);
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selected) {
        e.preventDefault();
        removeSelected();
      } else if (e.key === "Escape") {
        cancelPending();
        setTool(null);
        setMenu(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /** Ends typing and keeps the words. `keep`: the drawing stays selected, with its style bar (Done, Enter). */
  const saveText = (value: string, keep = false) => {
    const chart = chartRef.current;
    if (!chart || !textEdit) return;
    const text = value.replace(/\s+$/, "").slice(0, 1000);
    const o = chart.getOverlayById(textEdit.id);
    const ext = { ...((o?.extendData as object | null) ?? {}), editing: false };
    if (o && o.name !== "lbText") {
      // Words on a line or a shape: left empty, they go and the drawing stays.
      chart.overrideOverlay({ id: textEdit.id, extendData: { ...ext, text: text.trim() ? text : undefined } });
      if (text !== (textEdit.original ?? "")) scheduleSave();
    } else if (!text.trim()) {
      if (textEdit.fresh) chart.removeOverlay(textEdit.id);
      else chart.overrideOverlay({ id: textEdit.id, extendData: ext });
    } else {
      chart.overrideOverlay({ id: textEdit.id, extendData: { ...ext, text } });
      scheduleSave();
    }
    if (keep && (text.trim() || o?.name !== "lbText")) {
      const now = chart.getOverlayById(textEdit.id);
      if (now && BOXED.has(now.name)) chart.overrideOverlay({ id: now.id, extendData: { ...((now.extendData as object | null) ?? {}), handles: true } });
      setSelected(textEdit.id);
    }
    setTextEdit(null);
    setTextAt(null);
  };
  const saveTextRef = useRef(saveText);
  saveTextRef.current = saveText;
  // A press anywhere outside ends typing. Phones need this said: the chart takes the touch for itself, so the
  // editor never hears that it lost its place, and typing went on for ever.
  useEffect(() => {
    if (!textEdit?.id) return;
    const away = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.(".ct-text-edit, .ct-text-done")) saveTextRef.current(textRef.current?.value ?? "");
    };
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [textEdit?.id]);

  // Text is typed where it goes: an editor over the text's point, in its colour and size, with the
  // drawing itself hidden until it's done (a tap elsewhere, Done, or Enter; Shift + Enter starts a new line).
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !textEdit) return;
    const o = chart.getOverlayById(textEdit.id);
    const main = chart.getSize("candle_pane", DomPosition.Main);
    if (!o || !main) return;
    const px = chart.convertToPixel(o.points[0], { paneId: "candle_pane" }) as { x?: number; y?: number };
    if (typeof px.x !== "number" || typeof px.y !== "number") return;
    const ext = (o.extendData ?? {}) as { style?: DrawStyle; fxs?: number[] };
    chart.overrideOverlay({ id: textEdit.id, extendData: { ...ext, editing: true } });
    if (o.name !== "lbText") {
      const st = ext.style ?? defaultStyle(o.name as ToolId);
      const pts = o.points.map((q, k) => {
        const c = chart.convertToPixel(q, { paneId: "candle_pane" }) as { x?: number; y?: number };
        return { x: (c.x ?? 0) + (Number(ext.fxs?.[k]) || 0) * chart.getBarSpace(), y: c.y ?? 0 };
      });
      const at = wordsAnchor(o.name, pts, main, st);
      if (!at) return;
      const [cos, sin] = [Math.cos(at.angle), Math.sin(at.angle)];
      const look = wordsLook(st, at);
      setTextAt({
        x: main.left + at.x + at.dx * cos - at.dy * sin,
        y: main.top + at.y + at.dx * sin + at.dy * cos,
        style: { ...st, color: look.color, fill: look.fill, fillOn: Boolean(look.fill), borderOn: false, wrap: undefined },
        on: { ax: at.ax, ay: at.ay, max: Math.min(at.wrap ?? Infinity, main.width - 16) },
      });
      return;
    }
    setTextAt({ x: main.left + px.x + (Number((ext as { fx?: number }).fx) || 0) * chart.getBarSpace(), y: main.top + px.y, style: ext.style ?? defaultStyle("lbText") });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textEdit?.id]);
  useEffect(() => {
    if (!textAt) return;
    const el = textRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [textAt]);
  // Words on a drawing are typed where they'll sit, but never past the chart's edge.
  useLayoutEffect(() => {
    const el = textRef.current;
    const m = chartRef.current?.getSize("candle_pane", DomPosition.Main);
    if (!el || !m || !textAt) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    if (textAt.on) {
      const x = Math.max(m.left + 4, Math.min(textAt.x - textAt.on.ax * w, m.left + m.width - w - 4));
      const y = Math.max(m.top + 4, Math.min(textAt.y - textAt.on.ay * h, m.top + m.height - h - 4));
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    }
    // Done sits under the words, or over them at the chart's foot.
    const done = doneRef.current;
    if (!done) return;
    const [top, dh] = [el.offsetTop, done.offsetHeight];
    done.style.left = `${Math.max(m.left + 4, Math.min(el.offsetLeft, m.left + m.width - done.offsetWidth - 4))}px`;
    done.style.top = `${top + h + 8 + dh <= m.top + m.height ? top + h + 8 : Math.max(m.top + 4, top - dh - 8)}px`;
  }, [textAt, textEdit?.value]);

  // The floating style bar follows the selection.
  useEffect(() => {
    const o = selected ? chartRef.current?.getOverlayById(selected) : null;
    if (!o || !ids.current.has(o.id)) return setSelInfo(null);
    const tool = o.name as ToolId;
    const st = cleanStyle((o.extendData as { style?: unknown } | null)?.style) ?? defaultStyle(tool);
    setSelInfo({ tool, style: st, locked: Boolean(o.lock), words: Boolean((o.extendData as { text?: string } | null)?.text) });
    // Rechecked when the drawing in progress is finished (it's selected while being drawn).
  }, [selected, tool, textEdit?.id]);

  /** Write on the selected drawing (or change what's written), or take the words off. */
  const editWords = () => {
    const o = selected ? chartRef.current?.getOverlayById(selected) : null;
    if (!o) return;
    const text = (o.extendData as { text?: string } | null)?.text ?? "";
    setTextEdit({ id: o.id, value: text, fresh: false, original: text });
  };
  const removeWords = () => {
    const chart = chartRef.current;
    const o = selected ? chart?.getOverlayById(selected) : null;
    if (!chart || !o) return;
    chart.overrideOverlay({ id: o.id, extendData: { ...((o.extendData as object | null) ?? {}), text: undefined } });
    setSelInfo((s) => (s ? { ...s, words: false } : s));
    scheduleSave();
  };

  const restyleSelected = (st: DrawStyle) => {
    const chart = chartRef.current;
    const o = selected ? chart?.getOverlayById(selected) : null;
    if (!chart || !o || !selInfo) return;
    chart.overrideOverlay({ id: o.id, styles: overlayStyles(selInfo.tool, st), extendData: { ...((o.extendData as object | null) ?? {}), style: st } });
    setSelInfo({ ...selInfo, style: st });
    rememberStyle(selInfo.tool, st);
    scheduleSave();
  };
  /** A copy of the selected drawing next to it (below, else above, right or left: wherever the chart
   *  has room), selected, ready to drag or change. */
  const cloneSelected = () => {
    const chart = chartRef.current;
    const o = selected ? chart?.getOverlayById(selected) : null;
    const size = chart?.getSize("candle_pane", DomPosition.Main);
    if (!chart || !o || !size) return;
    const px = chart.convertToPixel(o.points as never, { paneId: "candle_pane" }) as { x?: number; y?: number }[];
    const xs = px.map((q) => q.x).filter((v): v is number => typeof v === "number");
    const ys = px.map((q) => q.y).filter((v): v is number => typeof v === "number");
    let points = o.points.map((p) => ({ ...p }));
    const extCopy = JSON.parse(JSON.stringify(o.extendData ?? {})) as { path?: number[] };
    if (xs.length === px.length && ys.length === px.length) {
      const ext = (o.extendData ?? {}) as { style?: DrawStyle; path?: number[] };
      const sizePx = o.name === "lbEmoji" ? (ext.style?.size ?? 28) * 1.2 : 0;
      // A text runs right and down from its point.
      const words = o.name === "lbText" ? textBox({ x: 0, y: 0 }, (o.extendData as { text?: string }).text ?? "Text", ext.style ?? defaultStyle("lbText")) : null;
      const x0 = Math.min(...xs), x1 = Math.max(...xs) + (words?.x1 ?? sizePx);
      let y0 = Math.min(...ys), y1 = Math.max(...ys) + (words?.y1 ?? sizePx);
      if (o.name === "circle" && px.length > 1) {
        const r = Math.hypot(xs[1] - xs[0], ys[1] - ys[0]);
        y0 = ys[0] - r;
        y1 = ys[0] + r;
      }
      if (o.name === "parallelStraightLine" && px.length > 2) {
        const all = channelHandles(xs.map((x, k) => ({ x, y: ys[k] }))).map((q) => q.y);
        y0 = Math.min(...all);
        y1 = Math.max(...all);
      }
      if (ext.path) {
        for (let k = 1; k < ext.path.length; k += 2) {
          const y = (chart.convertToPixel([{ value: ext.path[k] }] as never, { paneId: "candle_pane" }) as { y?: number }[])[0]?.y;
          if (typeof y === "number") {
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
          }
        }
      }
      const gap = 16;
      const h = Math.max(24, y1 - y0) + gap;
      const bar = chart.getBarSpace();
      const bars = Math.max(1, Math.ceil((Math.max(24, x1 - x0) + gap) / bar));
      const dirs: [number, number][] = [[0, h], [0, -h], [bars, 0], [-bars, 0]];
      const [db, dy] =
        dirs.find(([b, d]) => y0 + d >= 0 && y1 + d <= size.height && x0 + b * bar >= 0 && x1 + b * bar <= size.width) ?? [0, h];
      // A brush stroke keeps its prices in its path: those move by the same distance.
      if (dy && extCopy.path) {
        for (let k = 1; k < extCopy.path.length; k += 2) {
          const y = (chart.convertToPixel([{ value: extCopy.path[k] }] as never, { paneId: "candle_pane" }) as { y?: number }[])[0]?.y;
          const [q] = typeof y === "number" ? (chart.convertFromPixel([{ x: 0, y: y + dy }], { paneId: "candle_pane" }) as { value?: number }[]) : [];
          if (typeof q?.value === "number") extCopy.path[k] = q.value;
        }
      }
      points = o.points.map((p, k) => {
        const y = ys[k] + dy;
        const [q] = chart.convertFromPixel([{ x: 0, y }], { paneId: "candle_pane" }) as { value?: number }[];
        const value = typeof q?.value === "number" ? q.value : p.value;
        // Sideways by whole bars, so a point's share of a bar (fx) stays as it was.
        if (!db) return { ...p, value };
        const idx = typeof p.dataIndex === "number" ? p.dataIndex : chart.getDataList().findIndex((d) => d.timestamp === p.timestamp);
        if (idx < 0) return { ...p, value };
        const ni = idx + db;
        const t = chart.getDataList()[ni]?.timestamp;
        return typeof t === "number" ? { timestamp: t, value } : { dataIndex: ni, value };
      });
    }
    const id = chart.createOverlay({ ...NO_AXIS_MARKS,
      name: o.name,
      groupId: GROUP,
      points,
      extendData: extCopy,
      styles: o.styles ?? undefined,
      lock: false,
      ...handlers,
    } as OverlayCreate) as string | null;
    if (!id) return;
    ids.current.add(id);
    chart.overrideOverlay({ id, zLevel: ids.current.size });
    scheduleSave();
    chart.overrideOverlay({ id: o.id, extendData: { ...((o.extendData as object | null) ?? {}), handles: false } });
    setSelected(id);
    toast("Drawing cloned");
  };
  const lockSelected = () => {
    const chart = chartRef.current;
    if (!chart || !selected || !selInfo) return;
    chart.overrideOverlay({ id: selected, lock: !selInfo.locked });
    setSelInfo({ ...selInfo, locked: !selInfo.locked });
    scheduleSave();
  };

  // ── The list this chart was opened from: step to the previous / next stock ──
  useEffect(() => setList(readList(payload.exchange, payload.symbol)), [payload.exchange, payload.symbol]);
  // Every chart opened goes to the search's "Recently viewed".
  useEffect(() => addRecent({ exchange: payload.exchange, symbol: payload.symbol, name: payload.name ?? payload.symbol }), [payload.exchange, payload.symbol, payload.name]);
  const at = list ? list.items.findIndex((i) => i.exchange === payload.exchange && i.symbol === payload.symbol) : -1;
  // No list to step through (opened from search's All, a link or a bookmark): take the first of the
  // screener's lists that has this stock, else every ranked stock, so the wheel always swipes.
  useEffect(() => {
    if (at >= 0) return;
    // Markets: the wheel steps through the market pairs (BTC/USD, BTC/USDT, ETH/USDT, gold, EUR).
    if (market) {
      const items = Object.keys(MARKET_PAIRS).map((s) => ({ exchange: "MKT", symbol: s }));
      if (items.some((i) => i.symbol === symbol)) setList(saveList("Markets", items) ?? { name: "Markets", items, at: 0 });
      return;
    }
    let live = true;
    void loadSearchLists(demo, listExchange)
      .then((l) => {
        if (!live) return;
        const has = (items: { symbol: string }[]) => items.some((i) => i.symbol === symbol);
        const pickL = ([["GD Breakout", l.gdb], ["GD", l.gd], ["RT", l.rt], ["RS", l.rs]] as const).find(([, items]) => has(items));
        const [name, items] = pickL ?? (["All stocks", l.all] as const);
        if (!has(items)) return;
        // A saved list holds up to 500: the 500 around this stock.
        const k = items.findIndex((i) => i.symbol === symbol);
        const from = Math.max(0, Math.min(k - 250, items.length - 500));
        const saved = saveList(name, items.slice(from, from + 500).map((i) => ({ exchange: i.exchange as "NSE" | "BSE", symbol: i.symbol })));
        if (saved) setList(saved);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, at, market]);
  /**
   * Another stock or timeframe in the same chart, as TradingView does it: the candles are swapped in
   * place (no page change, the zoom stays) and the address bar follows. Back still returns to the
   * screener rather than through every stock.
   */
  const switchSeq = useRef(0);
  /** Resolves true once the new chart is on screen; false if it couldn't be loaded (or a newer switch won). */
  const switchTo = (ex: string, sym: string, wantTf: Timeframe) => new Promise<boolean>((done) => {
    // Markets open on 15-minute candles; a stock has no minutes, so it goes back to daily.
    const nextTf: Timeframe = ex === "MKT" ? (ex === exchange ? wantTf : split ? "1" : "15") : isIntraday(wantTf) ? "D" : wantTf;
    // Another stock or timeframe ends a replay.
    if (replayFull.current) endReplay(false);
    const url = chartUrl(ex, sym, nextTf);
    const seq = ++switchSeq.current;
    startTransition(async () => {
      const res = await cachedChart(ex, sym, nextTf, prefsRef.current.rsBench).catch((e: unknown) => {
        // A page from before an update: open the new stock on the new version.
        reloadIfStale(e, url);
        return null;
      });
      if (seq !== switchSeq.current) return done(false); // a newer switch won
      done(res?.ok === true);
      if (res?.ok) {
        setPayload(res.payload);
        // No state of our own: Next.js then takes the new address as the page's. Passing its own state
        // (window.history.state) made it ignore the change, and its next refresh (say, a renewed sign-in
        // cookie) put the first chart's address back, and the first chart with it.
        replaceUrl(url);
        document.title = `${sym} · Chart · LuxBoom`;
        post({ t: "stock", ex: res.payload.exchange, sym: res.payload.symbol });
      } else {
        // Not available (no candles yet, the hourly limit…): say why and stay on this chart, so the side
        // panel and everything else stay as they are.
        const why = res && !res.ok ? res.reason : null;
        toast(
          why === "none" ? `No chart for ${sym} yet. Charts fill in with the next scan.` : why === "limited" ? "You've opened a lot of charts in the last hour. Please try again in a while." : why === "off" ? "LuxChart is switched off for now." : `Couldn't load ${sym}. Try again in a moment.`,
          { tone: "error" },
        );
      }
    });
  });
  const switchRef = useRef(switchTo);
  switchRef.current = switchTo;
  // Split view: crosshair, drawings, stock and drawing tool follow the other side.
  useEffect(() => {
    post({ t: "tool", id: tool });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool]);
  useEffect(() => {
    if (!chanId) return;
    const ch = openSplitChannel(chanId);
    if (!ch) return;
    splitCh.current = ch;
    const chart = chartRef.current;
    const onCross = (d?: { paneId?: string; y?: number; dataIndex?: number; kLineData?: KLineData }) => {
      const c = chartRef.current;
      if (!c) return;
      const list = c.getDataList();
      const i = d?.dataIndex;
      if (!d?.kLineData || i == null || i < 0 || i >= list.length) return post({ t: "x", ts: null });
      let price: number | null = null;
      if (d.paneId === "candle_pane" && d.y != null) {
        const pt = c.convertFromPixel([{ y: d.y }], { paneId: "candle_pane" }) as Array<{ value?: number }>;
        price = pt[0]?.value ?? null;
      }
      post({ t: "x", ts: list[i].timestamp, next: i + 1 < list.length ? list[i + 1].timestamp : Number.MAX_SAFE_INTEGER, price });
    };
    chart?.subscribeAction(ActionType.OnCrosshairChange, onCross);
    ch.onmessage = (e: MessageEvent<SplitMsg>) => {
      const m = e.data;
      const c = chartRef.current;
      if (!m || m.from === selfId.current || !c) return;
      const p = payloadRef.current;
      if (m.t === "x") {
        if (m.ts == null) return c.executeAction(ActionType.OnCrosshairChange, {});
        const list = c.getDataList();
        const k = matchBar(list.map((b) => b.timestamp), m.ts, m.next);
        if (k < 0) return c.executeAction(ActionType.OnCrosshairChange, {});
        const at = c.convertToPixel([{ timestamp: list[k].timestamp, value: m.price ?? list[k].close }], { paneId: "candle_pane" }) as Array<{ x?: number; y?: number }>;
        if (at[0]?.x == null) return;
        c.executeAction(ActionType.OnCrosshairChange, { x: at[0].x, y: m.price == null ? undefined : at[0].y, paneId: "candle_pane" });
      } else if (m.t === "draw") {
        if (m.ex !== p.exchange || m.sym !== p.symbol || !loaded.current) return;
        // Our own change still waiting to be saved wins; it is sent across in a moment.
        if (savePending()) return;
        showDrawings(c, m.list as SavedDrawing[]);
        // That side is saving this list.
        base.current.list = m.list as SavedDrawing[];
      } else if (m.t === "focus") {
        setActiveSide("other");
      } else if (m.t === "active") {
        setPaneActive(m.on);
      } else if (m.t === "ready") {
        setOtherReady(true);
        post({ t: "active", on: activeSideRef.current === "other" });
      } else if (m.t === "tool") {
        if (m.id !== toolRef.current) pickToolRef.current(m.id as ToolId | null);
      } else if (m.t === "stock") {
        // Crypto ⇄ stock: the page reloads this side with fitting timeframes; nothing to do here.
        if (paneIdRef.current && (m.ex === "MKT") !== (p.exchange === "MKT")) return;
        if (m.ex !== p.exchange || m.sym !== p.symbol) switchRef.current(m.ex, m.sym, p.tf);
      }
    };
    return () => {
      chart?.unsubscribeAction(ActionType.OnCrosshairChange, onCross);
      ch.close();
      splitCh.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chanId]);
  // The bare side tells the page once its chart is drawn, so the page can drop its spinner.
  useEffect(() => {
    if (paneId && settled) post({ t: "ready" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paneId, settled]);
  const otherSrc = `${otherTf}:${exchange}:${split ? splitStart.current.sym : payload.symbol}`;
  useEffect(() => setOtherReady(false), [otherSrc]);
  const goTo = (item: { exchange: string; symbol: string } | null) => {
    if (!item) return;
    setMenu(null);
    void switchTo(item.exchange, item.symbol, tf);
  };

  // The stock search's lists load while the chart is being looked at, so the search opens with its
  // stocks already there (once the chart itself has painted, so it never slows the chart).
  useEffect(() => {
    const ex = listExchange;
    const run = () => preloadSearchLists(demo, ex);
    const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(run, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(run, 1200);
    return () => window.clearTimeout(t);
  }, [demo, exchange]);

  /** The right side's open panel (watch list or one of the screener's lists), or none. */
  const [sidePanel, setSidePanel] = useState<PanelId | null>(null);
  // Before the first paint, so a reloaded page never shows the chart without its panel for a moment.
  useLayoutEffect(() => {
    // One side of a split view: half the width, so the charts get it all (the panel opens on demand).
    if (splitPaneId()) return;
    const v = readLocal("lb_chart_side");
    if (v === "off") return setSidePanel(null);
    if (v === "tree" || PANELS.some((p) => p.id === v)) return setSidePanel(v as PanelId);
    // First visit: the list the chart came from, else the watch list.
    const t = tabForList(readList(payload.exchange, payload.symbol)?.name);
    setSidePanel(t === "all" ? "watch" : t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const openSide = (id: PanelId | null) => {
    setSidePanel(id);
    // The Object tree has no stocks: the arrow keys go back to the chart's own list.
    if (id === "tree") panelList.current = null;
    if (!splitPaneId()) writeLocal("lb_chart_side", id ?? "off");
  };
  /** The open side panel's stocks: the up / down arrow keys step through them. */
  const panelList = useRef<{ name: string; items: { exchange: string; symbol: string }[] } | null>(null);
  const onPanelList = useCallback((name: string, items: { exchange: string; symbol: string }[]) => {
    panelList.current = { name, items };
  }, []);
  /** A stock clicked in a list: the wheel and arrow keys follow that list from now on. */
  const goFromList = (item: { exchange: string; symbol: string }, name: string, items: { exchange: string; symbol: string }[]) => {
    const l = saveList(name, items);
    if (l) setList(l);
    goTo(item);
  };

  // The stock's themes, written on the chart (NSE; only while the admin shows members the themes).
  const [themeIndex, setThemeIndex] = useState<ThemeIndex | null>(null);
  const [themeOpen, setThemeOpen] = useState<number | null>(null);
  const seesThemes = Boolean(me?.isAdmin || me?.themesVisible);
  useEffect(() => {
    if (!settled || !seesThemes || exchange !== "NSE" || themeIndex) return;
    let live = true;
    // After the chart itself, so it never slows the chart.
    loadThemeNames(demo).then(
      (i) => live && setThemeIndex(i),
      () => {}, // the chart works without them
    );
    return () => {
      live = false;
    };
  }, [settled, seesThemes, exchange, demo, themeIndex]);
  const stockThemes = exchange === "NSE" ? themeIndex?.of.get(symbol) : undefined;

  // ── Bar replay, as on TradingView: Replay → pick a bar → play or step forward, every indicator
  //    worked out on the bars so far only (the server builds each step; nothing peeks ahead). ──
  type Replay = { phase: "select" } | { phase: "on"; at: number; playing: boolean };
  const [replay, setReplay] = useState<Replay | null>(null);
  const replayRef = useRef(replay);
  replayRef.current = replay;
  const [replaySpeed, setReplaySpeed] = useState(1);
  const [selectX, setSelectX] = useState<number | null>(null);
  const replaySeq = useRef(0);
  /** The bar the replay started from (index in the whole chart), marked with a line. */
  const replayStart = useRef<number | null>(null);
  const [startX, setStartX] = useState<number | null>(null);
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || replay?.phase !== "on" || replayStart.current === null) {
      setStartX(null);
      return;
    }
    const place = () => {
      const main = chart.getSize("candle_pane", DomPosition.Main);
      const px = chart.convertToPixel({ dataIndex: replayStart.current! }, { paneId: "candle_pane" }) as { x?: number };
      setStartX(main && typeof px.x === "number" ? main.left + px.x : null);
    };
    const run = () => requestAnimationFrame(place);
    run();
    chart.subscribeAction(ActionType.OnVisibleRangeChange, run);
    chart.subscribeAction(ActionType.OnPaneDrag, run);
    return () => {
      chart.unsubscribeAction(ActionType.OnVisibleRangeChange, run);
      chart.unsubscribeAction(ActionType.OnPaneDrag, run);
    };
  }, [replay?.phase, payload]);
  /** Pick mode: the date of the bar under the cursor. */
  const barDateAt = (x: number): string | null => {
    const chart = chartRef.current;
    const full = replayFull.current;
    const main = chart?.getSize("candle_pane", DomPosition.Main);
    if (!chart || !full || !main) return null;
    const [pt] = chart.convertFromPixel([{ x: x - main.left, y: 10 }], { paneId: "candle_pane" }) as { dataIndex?: number }[];
    const i = pt?.dataIndex;
    return typeof i === "number" && i >= 0 && i < full.candles.time.length ? fmtWhen(full.candles.time[i]) : null;
  };
  const startReplay = () => {
    setMenu(null);
    if (market) {
      toast("Bar replay is for stocks for now");
      return;
    }
    cancelPending();
    setTool(null);
    setSelectX(null);
    // Pick from all the bars (a replay already running shows the whole chart again to pick from).
    if (replayFull.current) setPayload(replayFull.current);
    else replayFull.current = payloadRef.current;
    replaySeq.current++;
    setReplay({ phase: "select" });
  };
  function endReplay(restore = true) {
    const full = replayFull.current;
    replayFull.current = null;
    replaySeq.current++;
    setReplay(null);
    setSelectX(null);
    if (restore && full) {
      setPayload(full);
      window.setTimeout(() => chartRef.current?.scrollToRealTime(200), 50);
    }
  }
  /** Shows the chart as it stood when bar `at` closed (`at` counts from the chart's first bar). */
  const replayTo = (at: number, playing: boolean) => {
    const full = replayFull.current;
    if (!full) return;
    const t = full.candles.time;
    if (at >= t.length - 1) {
      endReplay();
      toast("Replay reached the latest bar");
      return;
    }
    const seq = ++replaySeq.current;
    startTransition(async () => {
      const res = await chartReplay(full.exchange, full.symbol, full.tf, t[at + 1], fullKey.current === `${full.exchange}:${full.symbol}:${full.tf}`, prefsRef.current.rsBench).catch(staleOrNull);
      if (seq !== replaySeq.current || !replayFull.current) return;
      if (!res?.ok) {
        toast(res?.reason === "limited" ? "That's a lot of replay for one hour. Please try again later." : "Couldn't load that bar", { tone: "error" });
        setReplay((r) => (r?.phase === "on" ? { ...r, playing: false } : r));
        return;
      }
      setPayload(res.payload);
      setReplay({ phase: "on", at, playing });
    });
  };
  // Playing: the next bar once this one is on screen, at the chosen speed (bars per second).
  useEffect(() => {
    if (replay?.phase !== "on" || !replay.playing) return;
    const id = window.setTimeout(() => replayTo(replay.at + 1, true), Math.max(50, 1000 / replaySpeed));
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replay, replaySpeed]);
  /** The bar under x (px across the chart), from the whole chart; the replay starts there. */
  const pickReplayBar = (x: number) => {
    const chart = chartRef.current;
    const full = replayFull.current;
    const main = chart?.getSize("candle_pane", DomPosition.Main);
    if (!chart || !full || !main) return;
    const [pt] = chart.convertFromPixel([{ x: x - main.left, y: 10 }], { paneId: "candle_pane" }) as { dataIndex?: number }[];
    const n = full.candles.time.length;
    const at = Math.max(20, Math.min(n - 2, Math.round(pt?.dataIndex ?? n - 2)));
    setSelectX(null);
    replayStart.current = at;
    replayTo(at, false);
  };

  // ── Model Book: keep this chart with its day, a folder and a note; ?book= opens one as it stood that day. ──
  const [bookForm, setBookForm] = useState<{ day: string; min: string; max: string } | null>(null);
  const [book, setBook] = useState<BookEntry | null>(null);
  const openBookForm = () => {
    setMenu(null);
    // In a replay, the day it has reached.
    const time = (replayFull.current ?? payload).candles.time;
    setBookForm({ day: dayOf(candles.time[candles.time.length - 1]), min: dayOf(time[0]), max: dayOf(time[time.length - 1]) });
    setReplay((r) => (r?.phase === "on" ? { ...r, playing: false } : r));
  };
  const closeBookForm = useCallback(() => setBookForm(null), []);
  const saveToBook = async (form: BookForm) => {
    const p = replayFull.current ?? payloadRef.current;
    const at = Math.max(0, barOn(p.candles.time, form.day));
    const kept = p.tf as BookTf;
    await addToBook(demo, {
      folder: form.folder,
      note: form.note,
      shared: form.shared,
      exchange: p.exchange as "NSE" | "BSE",
      symbol: p.symbol,
      tf: kept,
      day: dayOf(p.candles.time[at]),
      ...bookSnapshot(p.candles, at, kept),
    });
    toast(`${p.symbol} saved to your Model Book`);
  };
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("book");
    if (!id || market) return;
    setBackHref("/model-book");
    let live = true;
    void (async () => {
      const entry = await readBook(demo, id).catch((e: Error) => {
        toast(e.message, { tone: "error" });
        return undefined;
      });
      if (!live || entry === undefined) return;
      let p = payloadRef.current;
      if (!entry || entry.symbol !== p.symbol || entry.exchange !== p.exchange) {
        toast("That chart is no longer in the Model Book", { tone: "error" });
        return;
      }
      let at = barOn(p.candles.time, entry.day);
      if (at < 60 && p.history === "more") {
        // Older than the years a chart starts with: the whole history.
        const res = await chartData(p.exchange, p.symbol, p.tf, true, prefsRef.current.rsBench).catch(staleOrNull);
        if (!live || payloadRef.current.symbol !== p.symbol || payloadRef.current.tf !== p.tf) return;
        if (res?.ok) {
          p = res.payload;
          fullKey.current = `${p.exchange}:${p.symbol}:${p.tf}`;
          setPayload(p);
          at = barOn(p.candles.time, entry.day);
        }
      }
      setBook(entry);
      if (at < 0) {
        toast("This chart's history starts after the saved day", { tone: "error" });
        return;
      }
      // More candles have come since it was saved: what happened next is brought up to date.
      if (entry.seen < AHEAD[entry.tf]) {
        const now = bookSnapshot(p.candles, at, entry.tf);
        if (now.seen > entry.seen) {
          setBook({ ...entry, ...now });
          void changeBook(demo, entry.id, now).catch(() => {});
        }
      }
      if (at >= 20 && at < p.candles.time.length - 1) {
        replayFull.current = p;
        replayStart.current = at;
        replayTo(at, false);
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Header actions ──
  const setTf = (next: Timeframe) => {
    if (split && !paneId && activeSide === "other") {
      setOtherTfPick({ key: splitTfKey, tf: next });
      writeLocal(splitTfKey, next);
      return;
    }
    if (next === tf) return;
    switchTo(exchange, symbol, next);
  };

  const flipTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    applyTheme(next);
  };

  const boomOpt = (k: keyof Omit<BoomOptions, "emas" | "tableRows">) =>
    changePrefs({ ...prefs, boom: { ...prefs.boom, [k]: !prefs.boom[k] } });
  /** Candles, Bars (open and close as ticks), Volume candles (width by volume) or Heikin Ashi, all in LuxBoom's volume colours. */
  const pickKind = (k: Kind) => {
    setKind(k);
    try {
      window.localStorage.setItem(KIND_KEY, k); markSettingsChanged();
    } catch {
      // Private mode: the choice lasts for this visit.
    }
  };
  const tableRowOpt = (k: TableRow) =>
    changePrefs({ ...prefs, boom: { ...prefs.boom, tableRows: { ...prefs.boom.tableRows, [k]: !prefs.boom.tableRows[k] } } });
  const emaOpt = (k: number) => {
    const emas = [...prefs.boom.emas] as BoomOptions["emas"];
    emas[k] = !emas[k];
    changePrefs({ ...prefs, boom: { ...prefs.boom, emas } });
  };
  const panel = (k: keyof Panels) => changePrefs({ ...prefs, panels: { ...prefs.panels, [k]: !prefs.panels[k] } });

  const updated = payload.updatedAt
    ? new Date(payload.updatedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })
    : null;
  const priceAt = livePrice && tf === "D" && quoteOf(livePrice, payload.symbol) ? ` · price ${liveTime(livePrice)} (NSE)` : "";
  const shownIndicators = [
    prefs.panels.boom && "LuxBoom",
    prefs.panels.pac && "Price action",
    prefs.panels.cp && "Candle patterns",
    prefs.panels.avwap && "Anchored VWAP",
    prefs.panels.rs && payload.rs && "LuxRS",
    prefs.panels.dvrs && payload.dvrs && "DVRS",
    prefs.panels.rsi && "RSI",
    prefs.panels.vol && "LuxVol",
    prefs.panels.sqz && "TTM Squeeze",
    prefs.panels.chan && "Deviation channel",
    prefs.panels.aura && "LuxSuper",
    prefs.panels.stage && payload.stage && "Stage analysis",
    seesTight && prefs.panels.tp && "Tight pivots",
    seesTight && prefs.panels.tight && "Tightness",
  ].filter(Boolean) as string[];
  const toolLabel = ALL_TOOLS.find((t) => t.id === tool)?.label;

  const orderedTools = toolOrder.map((id) => MAIN_TOOLS.find((t) => t.id === id)!).filter(Boolean);
  const moveTool = (from: ToolId, to: ToolId) => {
    const next = toolOrder.filter((id) => id !== from);
    next.splice(next.indexOf(to), 0, from);
    setToolOrder(next);
    // The left bar keeps the tools it shows: without its own saved list it would now follow the new order.
    writeLocal(PIN_KEY, JSON.stringify(pins));
    writeLocal(TOOL_ORDER_KEY, JSON.stringify(next));
  };
  const railTools = orderedTools.filter((t) => pins.includes(t.id));
  const togglePin = (id: ToolId) => {
    const next = pins.includes(id) ? pins.filter((p) => p !== id) : [...pins, id];
    setPins(next);
    writeLocal(PIN_KEY, JSON.stringify(next));
  };
  /** A tool in use that isn't in the left bar: its ••• button shows it. */
  const restTool = emojiOpen && !pins.includes("lbEmoji") ? "lbEmoji" : tool && !pins.includes(tool) ? tool : null;
  /** The sidebar's hover labels (placed against the screen: the sidebar scrolls and would cut them off). */
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const showTip = (el: HTMLElement) => {
    const b = el.closest<HTMLElement>("[data-tip]");
    if (!b || b.closest(".ct-pop")) return setTip(null);
    const r = b.getBoundingClientRect();
    const text = b.dataset.tip ?? "";
    setTip((t) => (t?.text === text && t.y === r.top + r.height / 2 ? t : { text, x: r.right + 8, y: r.top + r.height / 2 }));
  };
  const setCursor = (m: CursorMode) => {
    setCursorMode(m);
    writeLocal(CURSOR_KEY, m);
  };

  const saveFavs = (next: ToolId[]) => {
    setFavs(next);
    writeLocal(FAV_KEY, JSON.stringify(next));
  };
  /**
   * Drag a tool sideways along the favourites bar to change its place (mouse or finger). A press that
   * doesn't move is still a click; holding still is still "remove" (long press).
   */
  const favDragged = useRef(false);
  const dragFavTool = (e: React.PointerEvent, id: ToolId) => {
    if (e.button !== 0) return;
    const bar = favRef.current;
    if (!bar) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let order = favs;
    let moving = false;
    favDragged.current = false;
    const move = (ev: PointerEvent) => {
      if (!moving) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
        moving = true;
        favDragged.current = true;
        bar.setAttribute("data-sorting", "");
      }
      ev.preventDefault();
      const btns = [...bar.querySelectorAll<HTMLElement>("[data-fav]")];
      const at = btns.findIndex((b) => {
        const r = b.getBoundingClientRect();
        return ev.clientX < r.left + r.width / 2;
      });
      const rest = order.filter((f) => f !== id);
      const restIdx = at === -1 ? rest.length : Math.min(rest.length, btns.slice(0, at).filter((b) => b.dataset.fav !== id).length);
      const next = [...rest.slice(0, restIdx), id, ...rest.slice(restIdx)];
      if (next.join() !== order.join()) {
        order = next;
        setFavs(next);
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      bar.removeAttribute("data-sorting");
      if (moving) saveFavs(order);
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const toggleFav = (id: ToolId) => {
    if (favs.includes(id)) saveFavs(favs.filter((f) => f !== id));
    else if (favs.length >= FAV_MAX) toast(`The favourites bar holds ${FAV_MAX} tools; remove one first`, { tone: "error" });
    else saveFavs([...favs, id]);
  };
  const openToolMenu = (e: React.MouseEvent, id: ToolId) => {
    e.preventDefault();
    setToolMenu({ id, x: e.clientX, y: e.clientY });
  };
  /** Phones have no right-click: holding a tool for half a second opens the same menu. */
  const pressRef = useRef<{ timer: number; x: number; y: number; fired: boolean } | null>(null);
  const longPress = (id: ToolId) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse") return;
      const { clientX: x, clientY: y } = e;
      const p = { x, y, fired: false, timer: 0 };
      p.timer = window.setTimeout(() => {
        p.fired = true;
        setToolMenu({ id, x, y });
      }, 500);
      pressRef.current = p;
    },
    onPointerMove: (e: React.PointerEvent) => {
      const p = pressRef.current;
      if (p && !p.fired && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) clearTimeout(p.timer);
    },
    onPointerUp: () => {
      const p = pressRef.current;
      if (p && !p.fired) clearTimeout(p.timer);
    },
    onPointerCancel: () => {
      const p = pressRef.current;
      if (p) clearTimeout(p.timer);
    },
    // A long press shouldn't also pick the tool.
    onClickCapture: (e: React.MouseEvent) => {
      if (pressRef.current?.fired) {
        e.preventDefault();
        e.stopPropagation();
        pressRef.current = null;
      }
    },
  });
  useEffect(() => {
    if (!toolMenu) return;
    const close = () => setToolMenu(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", close);
    };
  }, [toolMenu]);
  /** Drag the bar by its grip, kept inside the chart area. */
  const favRef = useRef<HTMLDivElement>(null);
  // Whichever floating bar was touched last is on top. A touch anywhere else (a drawing, say, which opens
  // its style bar) puts the favourites bar back underneath.
  useEffect(() => {
    const touched = (e: PointerEvent) => {
      const bar = favRef.current;
      if (bar) bar.toggleAttribute("data-front", e.target instanceof Node && bar.contains(e.target));
    };
    window.addEventListener("pointerdown", touched, true);
    return () => window.removeEventListener("pointerdown", touched, true);
  }, []);
  const dragFav = (e: React.PointerEvent) => {
    const bar = favRef.current;
    const stage = bar?.parentElement;
    if (!bar || !stage) return;
    e.preventDefault();
    const s = stage.getBoundingClientRect();
    const b = bar.getBoundingClientRect();
    const dx = e.clientX - b.left;
    const dy = e.clientY - b.top;
    let last = favPos;
    const move = (ev: PointerEvent) => {
      const x = Math.min(Math.max(ev.clientX - dx - s.left, 0), Math.max(0, s.width - b.width));
      const y = Math.min(Math.max(ev.clientY - dy - s.top, 0), Math.max(0, s.height - b.height));
      last = { x: x / s.width, y: y / s.height };
      bar.style.left = `${x}px`;
      bar.style.top = `${y}px`;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setFavPos(last);
      writeLocal(FAV_POS_KEY, JSON.stringify(last));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const toolButton = (t: Tool) => (
    <button
      onContextMenu={(e) => openToolMenu(e, t.id)}
      data-menu-ok=""
      {...longPress(t.id)}
      key={t.id}
      type="button"
      className="ct-tool"
      aria-pressed={tool === t.id || (t.id === "lbEmoji" && emojiOpen)}
      aria-label={t.label}
      data-tip={t.key ? `${t.label}  ·  ${t.key}` : t.label}
      aria-keyshortcuts={t.key}
      {...(t.id === "lbEmoji" ? { "data-emoji-tool": "" } : {})}
      disabled={t.pro && !proReady}
      onClick={() => chooseTool(tool === t.id ? null : t.id)}
      // Drag a tool up or down the sidebar to reorder it (kept with the member's settings).
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/x-lb-tool", t.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("text/x-lb-tool")) e.preventDefault();
      }}
      onDrop={(e) => {
        const from = e.dataTransfer.getData("text/x-lb-tool") as ToolId;
        if (!from || from === t.id) return;
        e.preventDefault();
        moveTool(from, t.id);
      }}
    >
      <ToolIcon id={t.id} />
    </button>
  );

  // ── TradingView's price-scale buttons: A (auto-fit) on every panel, L (log) on the candles,
  //    and » back to the latest candle when scrolled away ──
  const measureScales = useCallback(() => {
    const chart = chartRef.current as (Chart & { getDrawPaneById?(id: string): { getAxisComponent(): { getAutoCalcTickFlag(): boolean } } | null }) | null;
    const box = boxRef.current;
    if (!chart || !box) return;
    const next = Object.keys(SCALE_PANES).flatMap((id) => {
      const y = chart.getSize(id, DomPosition.YAxis);
      if (!y || y.height < 40) return [];
      const auto = chart.getDrawPaneById?.(id)?.getAxisComponent().getAutoCalcTickFlag() ?? true;
      return [{ id, left: box.offsetLeft + y.left, top: box.offsetTop + y.top + y.height, width: y.width, auto }];
    });
    setScales((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    const ids = paneIds(chart).filter((id) => (chart.getSize(id)?.height ?? 0) > 40);
    const mv = maxRef.current
      ? []
      : ids.slice(1).flatMap((id) => {
          const m = chart.getSize(id, DomPosition.Main);
          return m ? [{ id, left: box.offsetLeft + m.left, top: box.offsetTop + m.top }] : [];
        });
    setMovers((prev) => (JSON.stringify(prev) === JSON.stringify(mv) ? prev : mv));
    const range = chart.getVisibleRange();
    setAwayFromLatest(range.realTo < chart.getDataList().length - 0.5);
  }, []);
  /** Moves a panel up one place (the candles too), and remembers the order. */
  const movePaneUp = (id: string) => {
    const chart = chartRef.current;
    if (!chart) return;
    const ids = paneIds(chart);
    const i = ids.indexOf(id);
    if (i < 1) return;
    [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
    orderPanes(chart, ids);
    // Hidden panels keep their place in the saved order (the Object tree lists them too).
    const all = fullOrder(prefs.paneOrder, PANE_DEFAULT);
    const shown = all.filter((p) => ids.includes(p));
    changePrefs({ ...prefs, paneOrder: all.map((p) => (ids.includes(p) ? ids[shown.indexOf(p)] : p)) });
    requestAnimationFrame(measureScales);
  };
  const autoScale = (id: string) => {
    const chart = chartRef.current as (Chart & {
      getDrawPaneById?(id: string): { getAxisComponent(): { setAutoCalcTickFlag(on: boolean): void } } | null;
      adjustPaneViewport?(h: boolean, w: boolean, u: boolean, y: boolean): void;
    }) | null;
    chart?.getDrawPaneById?.(id)?.getAxisComponent().setAutoCalcTickFlag(true);
    chart?.adjustPaneViewport?.(false, true, true, true);
    measureScales();
  };
  const toggleLog = (id: string) =>
    changePrefs({ ...prefs, [SCALE_PANES[id].log]: !prefs[SCALE_PANES[id].log] });
  const isLog = (id: string) => prefs[SCALE_PANES[id].log] === true;
  useEffect(() => {
    const chart = chartRef.current;
    const box = boxRef.current;
    if (!chart || !box) return;
    const run = () => requestAnimationFrame(measureScales);
    chart.subscribeAction(ActionType.OnVisibleRangeChange, run);
    chart.subscribeAction(ActionType.OnPaneDrag, run);
    const ro = new ResizeObserver(run);
    ro.observe(box);
    // Scales changed by hand (dragged, double-tapped) report back when the finger or button lifts.
    box.addEventListener("mouseup", run);
    box.addEventListener("touchend", run);
    run();
    return () => {
      chart.unsubscribeAction(ActionType.OnVisibleRangeChange, run);
      chart.unsubscribeAction(ActionType.OnPaneDrag, run);
      ro.disconnect();
      box.removeEventListener("mouseup", run);
      box.removeEventListener("touchend", run);
    };
  }, [measureScales]);
  // A / L show only over a price scale, as on TradingView: while the mouse is on it, or for a few
  // seconds after a tap on phones.
  useEffect(() => {
    const box = boxRef.current;
    const stage = box?.parentElement;
    if (!box || !stage) return;
    let hide: number | null = null;
    const scaleAt = (clientX: number, clientY: number) => {
      const chart = chartRef.current;
      if (!chart) return null;
      const r = box.getBoundingClientRect();
      const x = clientX - r.left;
      const y = clientY - r.top;
      for (const id of Object.keys(SCALE_PANES)) {
        const a = chart.getSize(id, DomPosition.YAxis);
        if (a && x >= a.left && x <= a.left + a.width && y >= a.top && y <= a.top + a.height) return id;
      }
      return null;
    };
    const paneAt = (clientX: number, clientY: number) => {
      const chart = chartRef.current;
      if (!chart) return null;
      const r = box.getBoundingClientRect();
      const y = clientY - r.top;
      if (clientX < r.left || clientX > r.right) return null;
      return paneIds(chart).find((id) => {
        const m = chart.getSize(id, DomPosition.Main);
        return m && y >= m.top && y <= m.top + m.height;
      }) ?? null;
    };
    const onMove = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest?.(".ct-mover")) {
        const p = paneAt(e.clientX, e.clientY);
        setHoverPane((cur) => (cur === p ? cur : p));
      }
      if ((e.target as HTMLElement).closest?.(".ct-scale-btns")) return;
      const id = scaleAt(e.clientX, e.clientY);
      setActiveScale((cur) => (cur === id ? cur : id));
    };
    const onLeave = () => {
      setActiveScale(null);
      setHoverPane(null);
    };
    const onTouch = (e: TouchEvent) => {
      if (e.touches.length !== 1 || (e.target as HTMLElement).closest?.(".ct-scale-btns")) return;
      const id = scaleAt(e.touches[0].clientX, e.touches[0].clientY);
      if (!id) return;
      setActiveScale(id);
      if (hide) window.clearTimeout(hide);
      hide = window.setTimeout(() => setActiveScale(null), 4000);
    };
    stage.addEventListener("mousemove", onMove);
    stage.addEventListener("mouseleave", onLeave);
    stage.addEventListener("touchstart", onTouch, { passive: true });
    return () => {
      if (hide) window.clearTimeout(hide);
      stage.removeEventListener("mousemove", onMove);
      stage.removeEventListener("mouseleave", onLeave);
      stage.removeEventListener("touchstart", onTouch);
    };
  }, []);

  // Panels come and go with the Indicators menu, and the log switch rescales.
  useEffect(() => {
    const t = window.setTimeout(measureScales, 60);
    return () => window.clearTimeout(t);
  }, [prefs, payload, compact, measureScales]);

  // ── Full screen and snapshot (top toolbar) ──
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const on = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };
  /** Saves the whole chart (all panels, drawings included) as a PNG, marked with who saved it. */
  /** The chart as a picture with a heading: downloaded, or copied to the clipboard to paste anywhere. */
  const snapshot = (mode: "download" | "copy") => {
    const chart = chartRef.current;
    if (!chart) return;
    const src = chart.getConvertPictureUrl(true, "png", palette(theme).bg);
    const name = `luxboom-${symbol.toLowerCase()}-${TF_NAME[tf].toLowerCase()}-${new Date().toISOString().slice(0, 10)}.png`;
    const picture = new Promise<HTMLCanvasElement>((resolve, reject) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
      // The picture is at the screen's pixel density: size the heading to match.
      const k = img.width / Math.max(1, boxRef.current?.clientWidth ?? img.width);
      const band = Math.round(44 * k);
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height + band;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      const pal = palette(theme);
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, band);
      // The stock's name large, then exchange, timeframe and date smaller beside it.
      const FONT = "-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, sans-serif";
      const title = market ? MARKET_NAMES[symbol] : symbol;
      ctx.fillStyle = pal.text;
      ctx.font = `700 ${Math.round(20 * k)}px ${FONT}`;
      ctx.textBaseline = "middle";
      ctx.fillText(title, 12 * k, band / 2);
      const after = 12 * k + ctx.measureText(title).width + 10 * k;
      ctx.fillStyle = pal.muted;
      ctx.font = `500 ${Math.round(14 * k)}px ${FONT}`;
      ctx.fillText(`${market ? "" : `${exchange} · `}${TF_NAME[tf]} · ${fmtWhen(candles.time[last])}`, after, band / 2);
      ctx.textAlign = "right";
      ctx.fillStyle = pal.muted;
      ctx.font = `600 ${Math.round(14 * k)}px ${FONT}`;
      // No watermark and no username on the picture (owner, 27 Nov 2026).
      ctx.fillText("LuxBoom", c.width - 10 * k, band / 2);
      resolve(c);
      };
      img.src = src;
    });
    if (mode === "download") {
      void picture.then((c) => {
        const a = document.createElement("a");
        a.href = c.toDataURL("image/png");
        a.download = name;
        a.click();
        toast("Chart image downloaded");
      });
      return;
    }
    // The clipboard item is made right away (Safari needs that), with the picture to follow.
    const blob = picture.then((c) => new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("no image"))), "image/png")));
    if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
      toast("This browser can't copy images. Use Download image.", { tone: "error" });
      return;
    }
    navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]).then(
      () => toast("Chart image copied. Paste it anywhere."),
      () => toast("Couldn't copy the image. Use Download image.", { tone: "error" }),
    );
  };

  // The Indicators menu: just the three indicators (show / hide, ⚙ for everything else), a drop-down
  // on desktop and a sheet from the footer on phones.
  /** The four indicators as one-click switches (the right strip). */
  const indicatorSwitches: IndicatorSwitch[] = [
    { id: "boom", label: "LuxBoom", on: prefs.panels.boom, toggle: () => panel("boom") },
    { id: "pac", label: "Price action", on: prefs.panels.pac, toggle: () => panel("pac") },
    { id: "cp", label: "Candle patterns", on: prefs.panels.cp, toggle: () => panel("cp") },
    { id: "avwap", label: "Anchored VWAP", on: prefs.panels.avwap, toggle: () => panel("avwap") },
    { id: "rs", label: "LuxRS", on: prefs.panels.rs && Boolean(payload.rs), disabled: !payload.rs, toggle: () => panel("rs") },
    { id: "dvrs", label: "DVRS", on: prefs.panels.dvrs && Boolean(payload.dvrs), disabled: !payload.dvrs, toggle: () => panel("dvrs") },
    { id: "rsi", label: "RSI", on: prefs.panels.rsi, toggle: () => panel("rsi") },
    { id: "vol", label: "LuxVol", on: prefs.panels.vol, toggle: () => panel("vol") },
    { id: "sqz", label: "TTM Squeeze", on: prefs.panels.sqz, toggle: () => panel("sqz") },
    { id: "chan", label: "Deviation channel", on: prefs.panels.chan, toggle: () => panel("chan") },
    { id: "aura", label: "LuxSuper", on: prefs.panels.aura, toggle: () => panel("aura") },
    { id: "stage" as const, label: "Stage analysis", on: prefs.panels.stage && Boolean(payload.stage), disabled: !payload.stage, toggle: () => panel("stage") },
    // Admins only for now (app/chart/actions.ts tightFor), so members don't see the switches.
    ...(seesTight
      ? [
          { id: "tp" as const, label: "Tight pivots", on: prefs.panels.tp, toggle: () => panel("tp") },
          { id: "tight" as const, label: "Tightness", on: prefs.panels.tight, toggle: () => panel("tight") },
        ]
      : []),
  ];
  /** The Object tree: every panel top to bottom, the price panel with its layers. */
  const treePanes: TreePane[] = fullOrder(prefs.paneOrder, PANE_DEFAULT).filter((id) => id !== PANES.tight || seesTight).map((id) => {
    if (id === "candle_pane") {
      return {
        id,
        rows: fullOrder(prefs.layers, LAYER_DEFAULT).filter((l) => l !== "LUXTIGHT" || seesTight).map((l) =>
          l === "candles"
            ? { id: l, label: `${symbol} · ${exchange === "MKT" ? "Markets" : exchange}, ${market ? TF_SHORT[tf] : `1${tf}`}`, on: true, candles: true }
            : { id: l, label: PANEL_TITLES[LAYER_PANEL[l]], on: prefs.panels[LAYER_PANEL[l]], toggle: () => panel(LAYER_PANEL[l]) },
        ),
      };
    }
    const k = PANE_PANEL[id];
    const off = (k === "rs" && !payload.rs) || (k === "dvrs" && !payload.dvrs);
    return { id, rows: [{ id, label: PANEL_TITLES[k], on: prefs.panels[k] && !off, disabled: off, toggle: () => panel(k) }] };
  });
  // Alerts (TradingView's): made here, checked by the scanner after each scan; what went off is polled
  // from the log and shown as a pop-up and, when allowed, a browser notification.
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [alertLog, setAlertLog] = useState<AlertLog[]>([]);
  const [alertSeed, setAlertSeed] = useState<AlertSeed | null>(null);
  // Phones: Back closes whatever is open over the chart, before it leaves the chart.
  useBackCloses("panel", menu !== null || styleOf !== null || settingsOpen || themeOpen !== null || bookForm !== null || emojiOpen || alertSeed !== null, () => {
    setMenu(null);
    setStyleOf(null);
    setSettingsOpen(false);
    setThemeOpen(null);
    setBookForm(null);
    setEmojiOpen(false);
    setAlertSeed(null);
  });
  const seenLog = useRef<Set<number> | null>(null);
  const loadAlerts = useCallback(async () => {
    try {
      const [a, l] = await Promise.all([listAlerts(demo), listLog(demo)]);
      setAlerts(a);
      setAlertLog(l);
      const fresh = l.filter((x) => !x.seen && seenLog.current && !seenLog.current.has(x.id));
      seenLog.current = new Set(l.map((x) => x.id));
      for (const x of fresh.slice(0, 3)) {
        toast(x.message, { action: { label: "Open", run: () => switchRef.current(x.exchange, x.symbol, payloadRef.current.tf) }, ms: 10000 });
        if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
          const opts = { body: x.message, tag: `lb-alert-${x.id}`, icon: "/app-icons/icon-192-bw.png", data: { url: `/chart/${x.exchange}/${encodeURIComponent(x.symbol)}` } };
          // Phones (and the Android app) only notify through the service worker.
          void navigator.serviceWorker?.getRegistration().then((reg) => {
            if (reg) return reg.showNotification("LuxBoom alert", opts);
            new Notification("LuxBoom alert", opts);
          }).catch(() => undefined);
        }
      }
    } catch {
      /* not signed in or offline: try again next time */
    }
  }, [demo]);
  useEffect(() => {
    if (paneId) return;
    void loadAlerts();
    const t = window.setInterval(() => !document.hidden && void loadAlerts(), 60_000);
    const vis = () => !document.hidden && void loadAlerts();
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [loadAlerts, paneId]);
  const alertsNew = alertLog.filter((l) => !l.seen).length;
  const lastPrice = () => {
    const c = payload.candles.close;
    return c[c.length - 1] ?? 0;
  };
  const newAlert = (extra: Partial<AlertSeed> = {}) => {
    setMenu(null);
    setAlertSeed({ exchange, symbol, price: lastPrice(), ...extra });
  };
  /** The selected drawing as an alert's level: horizontal lines as a value, sloped lines as a line, boxes and channels as two edges. */
  const drawingLevel = (): Partial<AlertSeed> | null => {
    const o = selected ? chartRef.current?.getOverlayById(selected) : null;
    const pts = (o?.points ?? []) as Array<{ timestamp?: number; value?: number }>;
    const ok = (p?: { timestamp?: number; value?: number }) => p?.value != null && Number.isFinite(p.value);
    if (!o || !ok(pts[0])) return null;
    const line = (a: { timestamp?: number; value?: number }, b: { timestamp?: number; value?: number }, shift = 0): Level => ({ type: "line", t1: a.timestamp!, v1: a.value! + shift, t2: b.timestamp!, v2: b.value! + shift });
    const sloped = (a: { timestamp?: number }, b: { timestamp?: number }) => a.timestamp != null && b.timestamp != null && a.timestamp !== b.timestamp;
    switch (o.name) {
      case "horizontalStraightLine":
      case "horizontalRayLine":
      case "priceLine":
        return { line: { type: "value", value: pts[0].value! }, drawingKey: selected! };
      case "segment":
      case "rayLine":
      case "arrow":
        if (!ok(pts[1]) || !sloped(pts[0], pts[1])) return null;
        return { line: line(pts[0], pts[1]), drawingKey: selected! };
      case "rect": {
        if (!ok(pts[1])) return null;
        const [hi, lo] = [Math.max(pts[0].value!, pts[1].value!), Math.min(pts[0].value!, pts[1].value!)];
        return { channel: { upper: { type: "value", value: hi }, lower: { type: "value", value: lo } }, drawingKey: selected! };
      }
      case "parallelStraightLine": {
        if (!ok(pts[1]) || !ok(pts[2]) || !sloped(pts[0], pts[1])) return null;
        const at = pts[0].value! + ((pts[1].value! - pts[0].value!) * (pts[2].timestamp! - pts[0].timestamp!)) / (pts[1].timestamp! - pts[0].timestamp!);
        const d = pts[2].value! - at;
        const a = line(pts[0], pts[1]);
        const b = line(pts[0], pts[1], d);
        return { channel: d > 0 ? { upper: b, lower: a } : { upper: a, lower: b }, drawingKey: selected! };
      }
    }
    return null;
  };
  const selLevel = !market && !paneId ? drawingLevel() : null;
  const alertsPanel = market ? null : (
    <AlertsPanel
      demo={demo}
      alerts={alerts}
      log={alertLog}
      onChanged={() => {
        const unseen = alertLog.filter((l) => !l.seen).map((l) => l.id);
        void (unseen.length ? markSeen(demo, unseen) : Promise.resolve()).catch(() => undefined).then(loadAlerts);
      }}
      onEdit={(a) => newAlert({ exchange: a.exchange ?? exchange, symbol: a.symbol ?? symbol, edit: a })}
      onGo={(ex, sym) => {
        setMenu(null);
        if (ex !== exchange || sym !== symbol) switchTo(ex, sym, tf);
      }}
    />
  );
  const objectTree = (
    <ObjectTree
      drawings={drawingRows}
      onDrawing={drawingAction}
      onDrawingOrder={reorderDrawings}
      panes={treePanes}
      onLayers={(ids) => changePrefs({ ...prefs, layers: ids })}
      onPanes={(ids) => {
        changePrefs({ ...prefs, paneOrder: ids });
        requestAnimationFrame(measureScales);
      }}
    />
  );
  const stars = prefs.stars ?? [];
  const toggleStar = (id: Panel) => changePrefs({ ...prefs, stars: stars.includes(id) ? stars.filter((k) => k !== id) : [...stars, id] });
  const indicatorItems = (
    <>
      <div className="ct-ind-head">
        <span>Indicators</span>
        <small>Star one to keep it in the right strip</small>
      </div>
      <div className="ct-ind-list" role="group" aria-label="Indicators">
        {indicatorSwitches.map((i) => {
          const id = i.id as Panel;
          const starred = stars.includes(id);
          return (
            <div key={id} className="ct-ind-row" data-on={i.on ? "" : undefined}>
              <Check on={i.on} onClick={i.toggle} strong disabled={i.disabled}>
                <span className="ct-ind-ico"><IndicatorIcon id={id} size={18} /></span>
                <span className="ct-ind-txt">
                  <span>{PANEL_TITLES[id]}</span>
                  <small>{id === "rs" && payload.benchmark ? `Strength vs ${benchName(payload.benchmark)}` : IND_NOTES[id]}</small>
                </span>
              </Check>
              <button type="button" className="ct-style-btn ct-star" aria-pressed={starred} aria-label={`${starred ? "Unstar" : "Star"} ${i.label}`} title={starred ? "Remove from the right strip" : "Add to the right strip"} onClick={() => toggleStar(id)}>
                <Star size={15} strokeWidth={1.9} fill={starred ? "currentColor" : "none"} aria-hidden="true" />
              </button>
              <StyleButton name={i.label} onClick={() => openStyles(id)} />
            </div>
          );
        })}
      </div>
    </>
  );

  const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${price(Math.abs(n))}`;
  const move = (c: number, prev: number | null) => {
    if (prev == null || !prev) return null;
    const d = c - prev;
    return <span className={d > 0 ? "up" : d < 0 ? "down" : ""}>{signed(d)} ({d > 0 ? "+" : d < 0 ? "−" : ""}{Math.abs((d / prev) * 100).toFixed(2)}%)</span>;
  };
  const tone = (c: number, o: number) => (c >= o ? "up" : "down");
  const circuit = band != null && !hover ? (
    <span className="ct-circuit" title={`Circuit limit ${band}% (NSE price band)`}>
      C <b>{band}%</b>
    </span>
  ) : null;
  const flagged = watched ? measures(watched.flags) : [];
  const badge = flagged.length && !hover ? (
    <button
      type="button"
      className="ct-flag"
      aria-haspopup="dialog"
      aria-expanded={menu === "flags"}
      aria-label={`${flagged.map((m) => m.title).join(", ")}: what it means`}
      onClick={() => setMenu(menu === "flags" ? null : "flags")}
    >
      {flagged[0].short}
      {flagged.length > 1 && <span>+{flagged.length - 1}</span>}
    </button>
  ) : null;
  const legend = hover ? (
    <>
      {(["O", "H", "L", "C"] as const).map((k) => {
        const v = k === "O" ? hover.k.open : k === "H" ? hover.k.high : k === "L" ? hover.k.low : hover.k.close;
        return (
          <span key={k} className="ct-ohlc">
            {k}
            <span className={tone(hover.k.close, hover.k.open)}>{price(v)}</span>
          </span>
        );
      })}
      {move(hover.k.close, hover.prev)}
    </>
  ) : (
    <>
      <span className={change > 0 ? "up" : change < 0 ? "down" : ""}>{price(candles.close[last])}</span>
      {move(candles.close[last], last > 0 ? candles.close[last - 1] : null)}
      {circuit}
      {badge}
    </>
  );

  return (
    <div className="chart-page" data-chart-theme={theme} data-pane={paneId ? "" : undefined} data-full={fullscreen && !compact ? "" : undefined}>
      {themeOpen !== null && (
        <ThemePanel
          demo={demo}
          themeId={themeOpen}
          symbol={symbol}
          onTheme={setThemeOpen}
          onClose={() => setThemeOpen(null)}
          onPick={(item, name, items) => {
            setThemeOpen(null);
            goFromList(item, name, items);
          }}
        />
      )}
      <CopyGuard active={!demo && Boolean(me) && !me?.isAdmin} />
      <header className="ct-head">
        <Link href={backHref} prefetch className="ct-back" aria-label="Back to the screener" onClick={(e) => {
          // Back in history only when the page before was the screener (it then shows from memory);
          // otherwise (a new tab, a bookmark, another site) straight to the screener, loaded ahead.
          let fromScreener = false;
          try {
            const ref = document.referrer ? new URL(document.referrer) : null;
            fromScreener = Boolean(ref && ref.origin === window.location.origin && !ref.pathname.startsWith("/chart"));
          } catch {
            fromScreener = false;
          }
          if (window.history.length > 1 && fromScreener) {
            e.preventDefault();
            backToPage();
          }
        }}>
          <ArrowLeft size={20} strokeWidth={1.9} aria-hidden="true" />
        </Link>
        <div className="ct-title ct-menu-wrap" data-market={market ? "" : undefined}>
          <h1>
            <button
              type="button"
              className="ct-pick-btn"
              aria-haspopup="dialog"
              aria-expanded={menu === "pick"}
              title="Change stock"
              aria-label={`${symbol} ${exchange}, change stock`}
              // Phones: the name is just a title; the ticker in the bottom bar opens the search.
              tabIndex={compact ? -1 : undefined}
              onClick={() => {
                if (compact) return;
                setMenu(menu === "pick" ? null : "pick");
              }}
            >
              <StockLogo symbol={symbol} size={26} />
              {/* Full company name, as on TradingView (the footer shows the ticker). */}
              <span className="ct-co">{payload.name || symbol}</span>
              <span className="ct-ex">{market ? "LIVE" : exchange}</span>
              <ChevronDown size={15} strokeWidth={2} aria-hidden="true" className="ct-pick-caret" />
            </button>
            {!market && <WatchStar demo={demo} exchange={exchange} symbol={symbol} size={17} className="watch-star ct-watch-star" />}
          </h1>
          {/* As on TradingView: the latest price and change, or the open / high / low / close of the candle under the crosshair. */}
          <p className="ct-legend" aria-live="off" aria-label={hover ? "Candle under the cursor" : "Last close"}>{legend}</p>
          {menu === "flags" && flagged.length > 0 && watched && (
            <div className="ct-pop ct-flags" role="dialog" aria-label={`Surveillance on ${symbol}`}>
              {flagged.map((m) => (
                <section key={m.short}>
                  <h2>{m.title}</h2>
                  <p>{m.text}</p>
                </section>
              ))}
              <small>
                From NSE&apos;s list of {new Date(`${watched.asOf}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}.
                Your broker may ask for more margin. Check before you trade.
              </small>
            </div>
          )}
          {menu === "pick" && (
            <StockSearch
              demo={demo}
              exchange={market ? "NSE" : exchange}
              symbol={symbol}
              startTab={tabForList(list?.name)}
              onClose={() => setMenu(null)}
              onPeek={(sym) => sym !== symbol && prefetchChart(market ? "NSE" : exchange, sym, isIntraday(tf) ? "D" : tf, prefs.rsBench)}
              onPick={async (item, from) => {
                // The search closes once the new chart is here. If it can't be loaded, the search stays
                // open with what was typed, instead of dropping back to the old chart.
                const same = item.exchange === exchange && item.symbol === symbol;
                if (!same && !(await switchTo(item.exchange, item.symbol, tf))) return;
                // Picked from a list: the wheel and side list follow that list from now on.
                if (from) {
                  const l = saveList(from.label, from.items);
                  if (l) setList(l);
                }
                setMenu((m) => (m === "pick" ? null : m));
              }}
            />
          )}
        </div>
        {/* Phones: the star (add to / remove from the watch list) at the top right; the list itself is in the bottom bar. */}
        {!market && (
          <span className="ct-watch-top">
            <WatchStar demo={demo} exchange={exchange} symbol={symbol} size={21} className="watch-star" />
          </span>
        )}
        <div className="ct-actions tb" role="toolbar" aria-label="Chart toolbar">
          {/* TradingView's top toolbar. Phones keep the footer, with these in its menus. */}
          <div className="tb-group" role="radiogroup" aria-label="Timeframe">
            {!market &&
              (["1h", "2h", "4h"] as const).map((v) => (
                <button key={v} type="button" className="tb-btn tb-soon" aria-disabled="true" data-tip="Coming soon" aria-label={`${v}: coming soon`}>
                  {v}
                </button>
              ))}
            {tfs.map((v) => (
              <button key={v} type="button" role="radio" className="tb-btn" aria-checked={(split && !paneId && activeSide === "other" ? otherTf : tf) === v} title={TF_NAME[v]} onClick={() => setTf(v)}>
                {TF_SHORT[v]}
              </button>
            ))}
          </div>
          <span className="tb-sep" aria-hidden="true" />
          <div className="ct-menu-wrap">
            <button type="button" className="tb-btn tb-kind" aria-label={`Chart type: ${KINDS.find(([k]) => k === kind)?.[1]}`} data-tip="Chart type" aria-haspopup="menu" aria-expanded={menu === "kind"} onClick={() => setMenu(menu === "kind" ? null : "kind")}>
              <KindIcon kind={kind} />
              <ChevronDown size={13} strokeWidth={2.2} aria-hidden="true" />
            </button>
            {menu === "kind" && (
              <div className="ct-pop ct-drop ct-drop-l" role="menu" aria-label="Chart type">
                {KINDS.map(([k, label]) => (
                  <button key={k} type="button" role="menuitemradio" aria-checked={kind === k} onClick={() => { setMenu(null); pickKind(k); }}>
                    <KindIcon kind={k} />
                    {label}
                    {kind === k && <CheckIcon size={16} strokeWidth={2} aria-hidden="true" className="ct-drop-end" />}
                  </button>
                ))}
              </div>
            )}
          </div>
          <span className="tb-sep" aria-hidden="true" />
          <div className="ct-menu-wrap">
            <button type="button" className="tb-btn tb-wide" aria-label="Indicators" data-tip="Indicators" aria-expanded={menu === "indicators"} aria-haspopup="true" onClick={() => setMenu(menu === "indicators" ? null : "indicators")}>
              <Layers size={18} strokeWidth={1.8} aria-hidden="true" />
              <span>Indicators</span>
            </button>
            {menu === "indicators" && !compact && (
              <div className="ct-pop ct-ind" role="group" aria-label="Indicators">
                {indicatorItems}
              </div>
            )}
          </div>
          {!market && (
            <button type="button" className="tb-btn tb-wide tb-roomy" data-tip="Create alert" aria-label="Create alert" onClick={() => newAlert()}>
              <AlarmClockPlus size={18} strokeWidth={1.8} aria-hidden="true" />
              <span>Alert</span>
            </button>
          )}
          <button type="button" className="tb-btn tb-wide tb-roomy" aria-pressed={replay !== null} data-tip="Bar replay" aria-label="Replay" onClick={() => (replay ? endReplay() : startReplay())}>
            <Rewind size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>Replay</span>
          </button>
          <span className="tb-fill" aria-hidden="true" />
          {fullscreen && (
            <button type="button" className="tb-btn tb-icon" aria-label="Exit full screen" data-tip="Exit full screen" onClick={toggleFullscreen}>
              <Minimize size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
          <div className="ct-menu-wrap tb-roomy">
            <button type="button" className="tb-btn tb-icon" aria-label="Snapshot" data-tip="Snapshot" aria-haspopup="menu" aria-expanded={menu === "snap"} onClick={() => setMenu(menu === "snap" ? null : "snap")}>
              <Camera size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
            {menu === "snap" && (
              <div className="ct-pop ct-snap" role="menu" aria-label="Snapshot">
                <button type="button" role="menuitem" onClick={() => { setMenu(null); snapshot("copy"); }}>
                  <Copy size={16} strokeWidth={1.8} aria-hidden="true" />
                  Copy image
                </button>
                <button type="button" role="menuitem" onClick={() => { setMenu(null); snapshot("download"); }}>
                  <Download size={16} strokeWidth={1.8} aria-hidden="true" />
                  Download image
                </button>
              </div>
            )}
          </div>
          <div className="ct-menu-wrap">
            <button
              type="button"
              className="tb-btn tb-icon tb-more"
              aria-label={viewDirty ? "More: changes not saved" : "More"}
              data-dirty={viewDirty ? "" : undefined}
              aria-haspopup="menu"
              aria-expanded={menu === "more"}
              onClick={() => setMenu(menu === "more" ? null : "more")}
            >
              <MoreHorizontal size={19} strokeWidth={2} aria-hidden="true" />
            </button>
            {menu === "more" && (
              <div className="ct-pop ct-drop ct-drop-r" role="menu" aria-label="More">
                <button type="button" role="menuitem" className="ct-drop-save" data-saved={viewDirty ? undefined : ""} disabled={!viewDirty || viewSaving} onClick={doSaveView}>
                  {viewDirty ? <Save size={18} strokeWidth={1.8} aria-hidden="true" /> : <CheckIcon size={18} strokeWidth={2} aria-hidden="true" />}
                  {viewSaving ? "Saving…" : viewDirty ? "Save" : "Saved"}
                  {viewDirty && <small aria-hidden="true">Keep this setup</small>}
                </button>
                {!market && !paneId && (
                  <button type="button" role="menuitem" onClick={openBookForm}>
                    <BookMarked size={18} strokeWidth={1.8} aria-hidden="true" />
                    Save to Model Book
                  </button>
                )}
                <span className="ct-drop-line" aria-hidden="true" />
                {/* Tablets: the buttons that don't fit in the bar. */}
                <div className="ct-drop-tight">
                  {!market && (
                    <button type="button" role="menuitem" onClick={() => { setMenu(null); newAlert(); }}>
                      <AlarmClockPlus size={18} strokeWidth={1.8} aria-hidden="true" />
                      Create alert
                    </button>
                  )}
                  <button type="button" role="menuitem" onClick={() => { setMenu(null); if (replay) endReplay(); else startReplay(); }}>
                    <Rewind size={18} strokeWidth={1.8} aria-hidden="true" />
                    {replay ? "Exit replay" : "Replay"}
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setMenu(null); snapshot("copy"); }}>
                    <Copy size={18} strokeWidth={1.8} aria-hidden="true" />
                    Copy image
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setMenu(null); snapshot("download"); }}>
                    <Download size={18} strokeWidth={1.8} aria-hidden="true" />
                    Download image
                  </button>
                  <span className="ct-drop-line" aria-hidden="true" />
                </div>
                {!paneId && (
                  <button
                    type="button"
                    role="menuitem"
                    className="tb-split"
                    onPointerEnter={() => setSplitWarm(true)}
                    onFocus={() => setSplitWarm(true)}
                    onClick={() => {
                      setMenu(null);
                      setSplit(!split);
                      writeLocal("lb_chart_split", split ? "off" : "on");
                    }}
                  >
                    <Columns2 size={18} strokeWidth={1.8} aria-hidden="true" />
                    {split ? "One chart" : "Split view"}
                    {!split && <small aria-hidden="true">Two timeframes</small>}
                  </button>
                )}
                {!paneId && split && (
                  <button
                    type="button"
                    role="menuitem"
                    className="tb-split"
                    onClick={() => {
                      setMenu(null);
                      setOtherLeft(!otherLeft);
                      writeLocal("lb_chart_split_side", otherLeft ? "right" : "left");
                    }}
                  >
                    <ArrowLeftRight size={18} strokeWidth={1.8} aria-hidden="true" />
                    Swap sides
                  </button>
                )}
                <button type="button" role="menuitem" onClick={() => { setMenu(null); toggleFullscreen(); }}>
                  {fullscreen ? <Minimize size={18} strokeWidth={1.8} aria-hidden="true" /> : <Maximize size={18} strokeWidth={1.8} aria-hidden="true" />}
                  {fullscreen ? "Exit full screen" : "Full screen"}
                </button>
                <span className="ct-drop-line" aria-hidden="true" />
                {/* These two leave the menu open, to step back several times. */}
                <button type="button" role="menuitem" disabled={!canUndo} onClick={undo}>
                  <Undo2 size={18} strokeWidth={1.8} aria-hidden="true" />
                  Undo
                  <small aria-hidden="true">Ctrl Z</small>
                </button>
                <button type="button" role="menuitem" disabled={!canRedo} onClick={redo}>
                  <Redo2 size={18} strokeWidth={1.8} aria-hidden="true" />
                  Redo
                  <small aria-hidden="true">Ctrl Shift Z</small>
                </button>
                <span className="ct-drop-line" aria-hidden="true" />
                <button type="button" role="menuitem" onClick={() => { setMenu(null); setSettingsOpen(true); }}>
                  <Settings size={18} strokeWidth={1.8} aria-hidden="true" />
                  Chart settings
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="ct-body">
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- only stops clicks reaching the backdrop, or a mouse shortcut with a keyboard control inside */}
        <nav
          className="ct-tools"
          aria-label="Drawing tools"
          onMouseOver={(e) => showTip(e.target as HTMLElement)}
          onFocus={(e) => showTip(e.target as HTMLElement)}
          onBlur={() => setTip(null)}
          onMouseLeave={() => setTip(null)}
          onMouseDown={() => setTip(null)}
          onScroll={() => setTip(null)}
        >
          {/* One button for the three cursors: back to the cursor while a tool is on, else their menu. */}
          <button
            type="button"
            className="ct-tool ct-tool-menu ct-menu-wrap"
            aria-pressed={tool === null}
            aria-label={`Cursor: ${CURSORS.find(([m]) => m === cursorMode)?.[1]}`}
            data-tip="Cursor: Cross, Arrow or Demonstration"
            aria-haspopup="menu"
            aria-expanded={menu === "cursor"}
            onClick={() => {
              if (tool !== null) pickTool(null);
              else setMenu(menu === "cursor" ? null : "cursor");
            }}
          >
            <ToolIcon id={cursorMode} />
          </button>
          <span className="ct-sep" aria-hidden="true" />
          {railTools.map(toolButton)}
          <button
            type="button"
            className="ct-tool ct-menu-wrap"
            aria-pressed={restTool !== null || menu === "tools"}
            aria-label="All drawing tools"
            data-tip={restTool ? ALL_TOOLS.find((t) => t.id === restTool)?.label : "All drawing tools"}
            data-emoji-tool=""
            aria-haspopup="dialog"
            aria-expanded={menu === "tools"}
            onClick={() => {
              setEmojiOpen(false);
              setToolQuery("");
              setMenu(menu === "tools" ? null : "tools");
            }}
          >
            {restTool ? <ToolIcon id={restTool} /> : <MoreHorizontal size={19} strokeWidth={2} aria-hidden="true" />}
          </button>
          <span className="ct-tools-gap" aria-hidden="true" />
          <button type="button" className="ct-tool" aria-pressed={magnet} aria-label="Magnet: snap to prices" data-tip="Magnet: snap to open, high, low or close" onClick={toggleMagnet}>
            <Magnet size={17} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button type="button" className="ct-tool" aria-pressed={hidden} aria-label={hidden ? "Show drawings" : "Hide drawings"} data-tip={hidden ? "Show drawings" : "Hide drawings"} onClick={toggleHidden}>
            {hidden ? <EyeOff size={17} strokeWidth={1.8} aria-hidden="true" /> : <Eye size={17} strokeWidth={1.8} aria-hidden="true" />}
          </button>
          <button type="button" className={confirmClear ? "ct-tool danger" : "ct-tool"} aria-label={confirmClear ? "Tap again to clear all drawings" : "Clear all drawings"} data-tip={confirmClear ? "Tap again to clear all drawings" : "Clear all drawings"} onClick={clearAll}>
            <Trash2 size={17} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </nav>

        {menu === "cursor" && !compact && (
          <div className="ct-pop ct-drop ct-rail-pop ct-menu-wrap" role="menu" aria-label="Cursor">
            {CURSORS.map(([m, label]) => (
              <button
                key={m}
                type="button"
                role="menuitemradio"
                aria-checked={cursorMode === m}
                onClick={() => {
                  pickTool(null);
                  setCursor(m);
                }}
              >
                <ToolIcon id={m} />
                {label}
                {cursorMode === m && <CheckIcon size={16} strokeWidth={2} aria-hidden="true" className="ct-drop-end" />}
              </button>
            ))}
          </div>
        )}
        {menu === "tools" && !compact && (
          <AllTools
            groups={TOOL_GROUPS}
            tools={MAIN_TOOLS}
            query={toolQuery}
            onQuery={setToolQuery}
            pins={pins}
            onPin={togglePin}
            active={tool}
            ready={proReady}
            onPick={(id) => {
              setMenu(null);
              chooseTool(id);
            }}
            onMenu={openToolMenu}
            press={longPress}
            onClose={() => setMenu(null)}
          />
        )}
        {tip && !menu && (
          <div className="ct-tip" role="tooltip" style={{ left: tip.x, top: tip.y }}>
            {tip.text}
          </div>
        )}
        {emojiOpen && (
          <EmojiPicker
            onClose={() => setEmojiOpen(false)}
            onPick={(e) => {
              emojiRef.current = e;
              pickTool("lbEmoji");
            }}
          />
        )}
        <div className="ct-split" data-on={split && !paneId ? "" : undefined} data-other-left={otherLeft ? "" : undefined}>
        <div
          className="ct-stage"
          data-active={split && !paneId && activeSide === "main" ? "" : undefined}
          onPointerDownCapture={() => {
            if (paneId) {
              setPaneActive(true);
              post({ t: "focus" });
            } else setActiveSide("main");
          }}
        >
          {pending && settled && <div className="ct-progress" role="progressbar" aria-label="Loading chart" />}
          {!settled && (
            <div className="ct-loading" aria-hidden="true">
              <span className="ct-spinner" aria-hidden="true" />
            </div>
          )}
          <div
            ref={boxRef}
            className="ct-chart"
            data-testid="chart"
            data-cursor={tool ? "draw" : cursorMode}
            // While a menu or the Indicators list is open the chart behind it doesn't react to the mouse
            // (no panel-border highlight); a click outside still closes the menu.
            data-blocked={menu && DROPDOWNS.has(menu) && !compact ? "" : undefined}

            role="img"
            aria-label={`${symbol} ${TF_NAME[tf].toLowerCase()} chart${shownIndicators.length ? ` with ${shownIndicators.join(", ")}` : ""}`}
          />
          <canvas ref={demoRef} className="ct-demo" aria-hidden="true" hidden={cursorMode !== "demo"} />
          {market && <span ref={countRef} className="ct-countdown" aria-hidden="true" hidden />}
          {stockThemes && !tool && !replay && (
            <div className="ct-themes" data-below={paneId || split ? "" : undefined}>
              <ThemeTagButton all tags={stockThemes} onOpen={setThemeOpen} />
            </div>
          )}
          {(paneId || split) && <span className="ct-tf-chip" aria-hidden="true">{TF_NAME[tf]}</span>}
          {replay?.phase === "on" && startX !== null && replayStart.current !== null && replayFull.current && (
            <span className="rp-start" style={{ left: startX, height: "calc(100% - 26px)" }} aria-hidden="true">
              <span className="rp-start-tag">Replay from {fmtWhen(replayFull.current.candles.time[replayStart.current])}</span>
            </span>
          )}
          {book && book.symbol === symbol && book.exchange === exchange && (
            <aside className="ct-book" aria-label="Model Book note">
              <div className="ct-book-head">
                <strong>
                  {book.folder} · {bookDate(book.day)}
                </strong>
                <button type="button" aria-label="Close note" onClick={() => setBook(null)}>
                  <X size={15} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              {book.note && <p>{book.note}</p>}
              {/* Not while it plays: that would give the ending away. */}
              {!replay && book.seen > 0 && book.best != null && book.worst != null && (
                <p>
                  Next {book.seen} {UNIT[book.tf]}: best +{book.best.toFixed(1)}%, worst {book.worst < 0 ? "−" : ""}
                  {Math.abs(book.worst).toFixed(1)}%
                </p>
              )}
            </aside>
          )}
          {replay?.phase === "select" && (
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut
            <div
              className="rp-select"
              data-testid="replay-select"
              onMouseMove={(e) => setSelectX(e.clientX - e.currentTarget.getBoundingClientRect().left)}
              onMouseLeave={() => setSelectX(null)}
              onClick={(e) => pickReplayBar(e.clientX - e.currentTarget.getBoundingClientRect().left)}
            >
              {selectX !== null && (
                <>
                  <span className="rp-cut" style={{ left: selectX }} aria-hidden="true">
                    {barDateAt(selectX) && <span className="rp-cut-tag">{barDateAt(selectX)}</span>}
                  </span>
                  <span className="rp-future" style={{ left: selectX }} aria-hidden="true" />
                </>
              )}
              <span className="rp-hint" role="status">
                {compact ? "Tap" : "Click"} a bar to start the replay from there
              </span>
            </div>
          )}
          {replay && (
            <div className="rp-bar" role="toolbar" aria-label="Replay controls">
              <button type="button" aria-label="Select bar" title="Select bar" aria-pressed={replay.phase === "select"} onClick={startReplay}>
                <Scissors size={17} strokeWidth={1.8} aria-hidden="true" />
              </button>
              <span className="rp-sep" aria-hidden="true" />
              <button
                type="button"
                aria-label={replay.phase === "on" && replay.playing ? "Pause" : "Play"}
                title={replay.phase === "on" && replay.playing ? "Pause (Shift+↓)" : "Play (Shift+↓)"}
                disabled={replay.phase !== "on"}
                onClick={() => replay.phase === "on" && setReplay({ ...replay, playing: !replay.playing })}
              >
                {replay.phase === "on" && replay.playing ? <Pause size={17} strokeWidth={1.8} aria-hidden="true" /> : <Play size={17} strokeWidth={1.8} aria-hidden="true" />}
              </button>
              <button type="button" aria-label="Forward one bar" title="Forward one bar (Shift+→)" disabled={replay.phase !== "on" || replay.playing} onClick={() => replay.phase === "on" && replayTo(replay.at + 1, false)}>
                <StepForward size={17} strokeWidth={1.8} aria-hidden="true" />
              </button>
              <select className="rp-speed" aria-label="Replay speed" value={replaySpeed} onChange={(e) => setReplaySpeed(Number(e.target.value))}>
                {REPLAY_SPEEDS.map((v) => (
                  <option key={v} value={v}>
                    {v}x
                  </option>
                ))}
              </select>
              {replay.phase === "on" && <span className="rp-date">{fmtWhen(candles.time[last])}</span>}
              <span className="rp-sep" aria-hidden="true" />
              <button type="button" aria-label="Exit replay" title="Exit replay (Esc)" onClick={() => endReplay()}>
                <X size={17} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </div>
          )}
          {favs.length > 0 && !compact && (paneId ? paneActive : !split || activeSide === "main") && (
            <div
              ref={favRef}
              className="ct-favbar"
              role="toolbar"
              aria-label="Favourite tools"
              style={{ left: `min(${(favPos.x * 100).toFixed(2)}%, calc(100% - ${favs.length * 36 + 30}px))`, top: `min(${(favPos.y * 100).toFixed(2)}%, calc(100% - 46px))` }}
            >
              <span className="ct-favgrip" onPointerDown={dragFav} title="Drag to move" aria-hidden="true">
                <svg width="8" height="16" viewBox="0 0 8 16"><g fill="currentColor"><circle cx="2" cy="3" r="1.3" /><circle cx="6" cy="3" r="1.3" /><circle cx="2" cy="8" r="1.3" /><circle cx="6" cy="8" r="1.3" /><circle cx="2" cy="13" r="1.3" /><circle cx="6" cy="13" r="1.3" /></g></svg>
              </span>
              {favs.map((id) => {
                const t = ALL_TOOLS.find((x) => x.id === id);
                if (!t) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    className="ct-tool"
                    aria-pressed={tool === id}
                    aria-label={t.label}
                    title={`${t.label}${t.key ? ` · ${t.key}` : ""} (right-click or hold to remove)`}
                    aria-keyshortcuts={t.key}
                    disabled={"pro" in t && Boolean(t.pro) && !proReady}
                    onClick={() => {
                      // The end of a drag to reorder is not a click.
                      if (favDragged.current) return void (favDragged.current = false);
                      chooseTool(tool === id ? null : id);
                    }}
                    onContextMenu={(e) => openToolMenu(e, id)}
                    data-menu-ok=""
                    data-fav={id}
                    {...longPress(id)}
                    onPointerDownCapture={(e) => dragFavTool(e, id)}
                  >
                    <ToolIcon id={id} />
                  </button>
                );
              })}
            </div>
          )}
          {toolMenu && (
            <div className="ct-pop ct-toolmenu" role="menu" style={{ position: "fixed", left: toolMenu.x, top: toolMenu.y }} onPointerDown={(e) => e.stopPropagation()}>
              <button
                type="button"
                role="menuitem"
                disabled={!favs.includes(toolMenu.id) && favs.length >= FAV_MAX}
                onClick={() => {
                  toggleFav(toolMenu.id);
                  setToolMenu(null);
                }}
              >
                <Star size={15} strokeWidth={1.9} fill={favs.includes(toolMenu.id) ? "currentColor" : "none"} aria-hidden="true" />
                {favs.includes(toolMenu.id) ? "Remove from favourites bar" : favs.length >= FAV_MAX ? `Favourites bar is full (${FAV_MAX})` : "Add to favourites bar"}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  togglePin(toolMenu.id);
                  setToolMenu(null);
                }}
              >
                <PanelLeft size={15} strokeWidth={1.9} aria-hidden="true" />
                {pins.includes(toolMenu.id) ? "Remove from the left bar" : "Keep in the left bar"}
              </button>
            </div>
          )}
          {movers.map((m) => (
            <button
              key={m.id}
              type="button"
              className={hoverPane === m.id ? "ct-mover shown" : "ct-mover"}
              style={{ left: m.left + 4, top: m.top + 4 }}
              aria-label="Move this panel up"
              title="Move up"
              onClick={() => movePaneUp(m.id)}
            >
              <ArrowUp size={14} strokeWidth={2} aria-hidden="true" />
            </button>
          ))}
          {scales.map((sc) => (
            <div
              key={sc.id}
              className={activeScale === sc.id ? "ct-scale-btns shown" : "ct-scale-btns"}
              style={{ left: sc.left, top: sc.top - (compact ? 21 : 24), width: sc.width }}
              onMouseEnter={() => setActiveScale(sc.id)}
            >
              <button
                type="button"
                aria-pressed={sc.auto}
                aria-label={`Auto-fit ${SCALE_PANES[sc.id].name} scale`}
                title="Auto (fits the data to the screen)"
                onClick={() => autoScale(sc.id)}
              >
                A
              </button>
              {(
                <button
                  type="button"
                  aria-pressed={isLog(sc.id)}
                  aria-label={`Logarithmic ${SCALE_PANES[sc.id].name} scale`}
                  title="Logarithmic scale (L)"
                  onClick={() => toggleLog(sc.id)}
                >
                  L
                </button>
              )}
            </div>
          ))}
          {awayFromLatest && scales[0] && (
            <button
              type="button"
              className="ct-to-latest"
              style={{ left: scales[0].left - 40, top: scales[0].top - 34 }}
              aria-label="Scroll to the latest candle"
              title="Scroll to the latest candle"
              onClick={() => chartRef.current?.scrollToRealTime(250)}
            >
              <ChevronsRight size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
          {selInfo && !textEdit && (
            <DrawingBar
              tool={selInfo.tool}
              style={selInfo.style}
              onChange={restyleSelected}
              onDelete={removeSelected}
              onClone={cloneSelected}
              onWords={(WORDS.has(selInfo.tool) || selInfo.tool === "lbText") && !selInfo.locked ? editWords : undefined}
              words={selInfo.words}
              onNoWords={removeWords}
              onAlert={selLevel ? () => newAlert(selLevel) : undefined}
              locked={selInfo.locked}
              onLock={lockSelected}
            />
          )}
          {textEdit && textAt && (
            <textarea
              ref={textRef}
              className="ct-text-edit"
              aria-label="Text on the chart"
              placeholder={textAt.on ? "Add text" : "Text"}
              maxLength={1000}
              rows={measureBlock(textEdit.value, textAt.style, textAt.style.wrap).lines.length}
              value={textEdit.value}
              style={{
                // Border 1 + this padding puts the words where the chart draws them (2 px in from the point).
                ...(textAt.on ? { maxWidth: textAt.on.max } : { left: textAt.x + 1 - editPad.x, top: textAt.y - 1 - editPad.y }),
                ...(textAt.style.wrap ? { boxSizing: "content-box", width: textAt.style.wrap, minWidth: 0 } : {}),
                padding: `${editPad.y}px ${editPad.x}px`,
                borderRadius: hasChip(textAt.style) ? 6 : undefined,
                color: textAt.style.color,
                font: fontOf(textAt.style),
                textAlign: textAt.style.align ?? (textAt.on ? "center" : "left"),
                lineHeight: `${textLineHeight(textAt.style.size ?? 14)}px`,
                background: textAt.style.fillOn ? textAt.style.fill : textAt.on ? "color-mix(in srgb, var(--bg) 82%, transparent)" : "transparent",
              }}
              onChange={(e) => setTextEdit({ ...textEdit, value: e.target.value })}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.nativeEvent.isComposing) return;
                // Enter finishes, Shift + Enter starts a new line. On a phone's keyboard, which has no such
                // pair, Enter is the new line and Done (or a tap outside) finishes. Escape keeps the words too.
                const newLine = !e.ctrlKey && !e.metaKey && (e.shiftKey || matchMedia("(pointer: coarse)").matches);
                if (e.key === "Escape" || (e.key === "Enter" && !newLine)) {
                  e.preventDefault();
                  saveText(textEdit.value, true);
                }
              }}
              onBlur={() => saveText(textEdit.value)}
            />
          )}
          {textEdit && textAt && (
            <button ref={doneRef} type="button" className="ct-text-done" title="Done (Enter). Shift + Enter for a new line" onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => saveText(textEdit.value, true)}>
              <CheckIcon size={15} strokeWidth={2.4} aria-hidden="true" />
              Done
            </button>
          )}
          {(toolLabel || confirmClear || saveState === "error" || saveState === "loaderror") && (
            <div className="ct-hint" role="status">
              {confirmClear ? (
                <span>Tap the bin again to clear all drawings on {symbol}</span>
              ) : toolLabel ? (
                <>
                  <span>{toolLabel}: {compact ? "tap" : "click"} on the chart</span>
                  <button type="button" onClick={() => pickTool(null)} aria-label="Stop drawing">
                    <X size={15} strokeWidth={2} aria-hidden="true" />
                  </button>
                </>
              ) : saveState === "loaderror" ? (
                <span className="err">Your saved drawings didn&apos;t load. Trying again; new ones save after that.</span>
              ) : (
                <span className="err">Drawings couldn&apos;t be saved. Check your connection.</span>
              )}
            </div>
          )}
          <div className="ct-foot">
            <span>
              {TF_NAME[tf]} · {fmtWhen(candles.time[last])}
              {market ? " · live · prices: Binance (US$)" : updated && ` · updated ${updated}${priceAt}`}
            </span>
            {saveState === "saving" && <span>Saving…</span>}
            {saveState === "saved" && <span>Drawings saved</span>}
            {loadingOlder && <span>Loading older candles…</span>}
            {pending && (
              <span className="ct-spin">
                <RefreshCw size={12} strokeWidth={2} aria-hidden="true" /> Loading
              </span>
            )}
          </div>
        </div>
          {(split || splitWarm) && !paneId && (
            <div className="ct-other" data-warm={split ? undefined : ""} data-active={split && activeSide === "other" ? "" : undefined} aria-hidden={split ? undefined : true}>
              <iframe
                key={`${splitId}:${exchange}:${otherTf}`}
                src={`/chart/${exchange}/${encodeURIComponent(splitStart.current.sym)}?tf=${otherTf}&pane=${splitId}`}
                title={`${symbol} ${TF_NAME[otherTf].toLowerCase()} chart`}
                tabIndex={split ? undefined : -1}
              />
              {!otherReady && (
                <div className="ct-loading" aria-hidden="true">
                  <span className="ct-spinner" aria-hidden="true" />
                </div>
              )}
            </div>
          )}
        </div>
        {!compact && (
          <SidePanel demo={demo} exchange={listExchange} current={{ exchange, symbol }} open={sidePanel} onOpen={openSide} onGo={goFromList} onList={onPanelList} indicators={indicatorSwitches.filter((i) => stars.includes(i.id as Panel))} tree={objectTree} alerts={alertsPanel} alertsNew={alertsNew} onRecord={(me ? me.isAdmin : adminHint) || demo ? openRecorder : undefined} />
        )}
      </div>

      {/* Phones: a footer like TradingView's app (the side toolbar is hidden there). */}
      <nav className="ct-dock" aria-label="Chart controls">
        <div className="ct-dock-left">
          <StockWheel
            items={list?.items ?? []}
            at={at}
            symbol={payload.symbol}
            listName={list?.name ?? null}
            onGo={goTo}
            onPeek={(i) => i.exchange !== "MKT" && prefetchChart(i.exchange, i.symbol, isIntraday(tf) ? "D" : tf, prefs.rsBench)}
            // A tap on the ticker opens the search (TradingView's app); a swipe still steps through the list.
            onOpenList={() => setMenu(menu === "pick" ? null : "pick")}
            listOpen={menu === "pick"}
            openLabel="Search stocks"
            alwaysOpen
            maxWidth="32vw"
          />
          {/* The timeframe as a second wheel, like TradingView's app: swipe it, or tap for the list. */}
          <StockWheel
            className="ct-wheel-tf"
            noun="timeframe"
            maxWidth="20vw"
            items={tfs.map((v) => ({ exchange: "TF", symbol: tfWheel(v) }))}
            at={Math.max(0, tfs.indexOf(tf))}
            symbol={tfWheel(tf)}
            listName="Timeframe"
            openLabel="Change timeframe"
            onGo={(i) => setTf(tfs.find((v) => tfWheel(v) === i.symbol) ?? tf)}
            onPeek={(i) => !market && prefetchChart(exchange, symbol, tfs.find((v) => tfWheel(v) === i.symbol) ?? tf, prefs.rsBench)}
            onOpenList={() => setMenu(menu === "tf" ? null : "tf")}
            listOpen={menu === "tf"}
          />
        </div>
        <div className="ct-dock-actions">
          <button type="button" className="ct-dock-btn" aria-label="Drawing tools" aria-pressed={tool !== null} aria-expanded={menu === "draw"} onClick={() => setMenu(menu === "draw" ? null : "draw")}>
            <Pencil size={21} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button type="button" className="ct-dock-btn" aria-label="Copy chart" title="Copy chart" onClick={() => snapshot("copy")}>
            <Copy size={21} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button type="button" className="ct-dock-btn" aria-label="Undo" disabled={!canUndo} onClick={undo}>
            <Undo2 size={21} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button type="button" className="ct-dock-btn" aria-label="More" aria-expanded={menu === "dockMore"} onClick={() => setMenu(menu === "dockMore" ? null : "dockMore")}>
            <MoreHorizontal size={21} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      </nav>

      {bookForm && (
        <BookDialog
          title={`Save ${symbol} to Model Book`}
          start={{ folder: "", note: "", shared: false, day: bookForm.day }}
          days={bookForm}
          demo={demo}
          isAdmin={demo || Boolean(me?.isAdmin)}
          onSave={saveToBook}
          onClose={closeBookForm}
        />
      )}
      <PhoneNav
        section="chart"
        showThemes={(me ? seesThemes : themesHint) || demo}
        hrefs={{ today: todayHref, setups: setupHref, themes: themesHref, menu: menuHref }}
        again={() => chartRef.current?.scrollToRealTime(250)}
      />
      {menu === "dockMore" && (
        // Phones: everything the desktop toolbar and sidebars offer, in one full-screen menu.
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut
        <div className="mm-back" onClick={() => setMenu(null)}>
        {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut */}
        <div className="mm" role="dialog" aria-modal="true" aria-label="More" onClick={(e) => e.stopPropagation()}>
          <span className="mm-grab" aria-hidden="true" />
          <header className="mm-head">
            <div className="mm-title">
              <strong>{symbol}</strong>
              <span className="mm-info">
                {TF_NAME[tf]} · {fmtWhen(candles.time[last])}
                {market ? " · live · prices: Binance (US$)" : updated && ` · updated ${updated}${priceAt}`}
                {saveState === "saving" && " · Saving…"}
                {saveState === "saved" && " · Drawings saved"}
              </span>
            </div>
            <button type="button" className="mm-save" disabled={!viewDirty || viewSaving} onClick={doSaveView}>
              {viewDirty ? <Save size={16} strokeWidth={1.8} aria-hidden="true" /> : <CheckIcon size={16} strokeWidth={2} aria-hidden="true" />}
              <span>{viewSaving ? "Saving…" : viewDirty ? "Save" : "Saved"}</span>
            </button>
            <button type="button" className="mm-close" aria-label="Close menu" onClick={() => setMenu(null)}>
              <X size={20} strokeWidth={2} aria-hidden="true" />
            </button>
          </header>
          <div className="mm-body">
            <section className="mm-sec">
              <h3>Tools</h3>
              <div className="mm-tiles mm-tiles-3">
                <button type="button" className="mm-tile" onClick={() => setMenu("indicators")}>
                  <ChartLine size={28} strokeWidth={1.8} aria-hidden="true" />
                  <span>Indicators</span>
                </button>
                <button type="button" className="mm-tile" aria-pressed={replay !== null} onClick={() => { setMenu(null); if (replay) endReplay(); else startReplay(); }}>
                  <Rewind size={28} strokeWidth={1.8} aria-hidden="true" />
                  <span>{replay ? "Exit bar replay" : "Bar replay"}</span>
                </button>
                {!market && (
                  <button type="button" className="mm-tile" onClick={() => setMenu("alerts")}>
                    <AlarmClock size={28} strokeWidth={1.8} aria-hidden="true" />
                    <span>Alerts{alertsNew ? ` (${alertsNew} new)` : ""}</span>
                  </button>
                )}
                <button type="button" className="mm-tile" onClick={() => setMenu("tree")}>
                  <Layers size={28} strokeWidth={1.8} aria-hidden="true" />
                  <span>Object tree</span>
                </button>
                {!market && (
                  <button type="button" className="mm-tile" onClick={openBookForm}>
                    <BookMarked size={28} strokeWidth={1.8} aria-hidden="true" />
                    <span>Model Book</span>
                  </button>
                )}
                <button type="button" className="mm-tile" onClick={() => { setMenu(null); setSettingsOpen(true); }}>
                  <Settings size={28} strokeWidth={1.8} aria-hidden="true" />
                  <span>Chart settings</span>
                </button>
                <button type="button" className="mm-tile" disabled={!canRedo} onClick={redo}>
                  <Redo2 size={28} strokeWidth={1.8} aria-hidden="true" />
                  <span>Redo</span>
                </button>
              </div>
            </section>
            <section className="mm-sec">
              <h3>Lists</h3>
              <div className="mm-tiles mm-tiles-3">
                <button type="button" className="mm-tile" onClick={() => setMenu("watch")}>
                  <PanelIcon id="watch" size={28} />
                  <span>Watch list</span>
                </button>
                {PANELS.filter((p) => p.id !== "watch").map((p) => (
                  <button key={p.id} type="button" className="mm-tile" onClick={() => { setPhoneTab(p.id as Exclude<PanelId, "watch" | "tree" | "alerts">); setMenu("tab"); }}>
                    <PanelIcon id={p.id} size={28} />
                    <span>{p.label}</span>
                  </button>
                ))}
              </div>
            </section>
            <section className="mm-sec">
              <h3>Chart</h3>
              <div className="mm-row">
                <span>Chart type</span>
                <div className="cs-seg mm-kinds" role="radiogroup" aria-label="Chart type">
                  {KINDS.map(([k, label]) => (
                    <button key={k} type="button" role="radio" aria-checked={kind === k} aria-label={label} title={label} onClick={() => pickKind(k)}>
                      <KindIcon kind={k} size={26} />
                    </button>
                  ))}
                </div>
              </div>
            </section>
            <section className="mm-sec">
              <h3>Image</h3>
              <div className="mm-tiles">
                <button type="button" className="mm-tile" onClick={() => { setMenu(null); snapshot("copy"); }}>
                  <Copy size={28} strokeWidth={1.8} aria-hidden="true" />
                  <span>Copy chart image</span>
                </button>
                <button type="button" className="mm-tile" onClick={() => { setMenu(null); snapshot("download"); }}>
                  <Download size={28} strokeWidth={1.8} aria-hidden="true" />
                  <span>Download chart image</span>
                </button>
              </div>
            </section>
            <section className="mm-sec">
              <h3>Drawings</h3>
              <div className="mm-row">
                <span className="mm-label">
                  <Magnet size={19} strokeWidth={1.8} aria-hidden="true" />
                  Magnet: snap to prices
                </span>
                <button type="button" role="switch" className="db-toggle" aria-checked={magnet} aria-label="Magnet" onClick={toggleMagnet}>
                  <span aria-hidden="true" />
                </button>
              </div>
              <div className="mm-row">
                <span className="mm-label">
                  <Eye size={19} strokeWidth={1.8} aria-hidden="true" />
                  Show drawings
                </span>
                <button type="button" role="switch" className="db-toggle" aria-checked={!hidden} aria-label="Show drawings" onClick={toggleHidden}>
                  <span aria-hidden="true" />
                </button>
              </div>
              <button type="button" className={confirmClear ? "mm-item danger" : "mm-item"} onClick={clearAll}>
                <Trash2 size={19} strokeWidth={1.8} aria-hidden="true" />
                <span>{confirmClear ? "Tap again to clear all drawings" : "Clear all drawings"}</span>
              </button>
            </section>
          </div>
        </div>
        </div>
      )}

      {menu === "draw" && (
        // Phones: the drawing tools, in the same bottom sheet as the ⋯ menu.
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut
        <div className="mm-back" onClick={() => setMenu(null)}>
          {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut */}
          <div className="mm" role="dialog" aria-modal="true" aria-label="Drawing tools" onClick={(e) => e.stopPropagation()}>
            <span className="mm-grab" aria-hidden="true" />
            <header className="mm-head">
              <div className="mm-title">
                <strong>Drawings</strong>
              </div>
              <button type="button" className="mm-close" aria-label="Close drawing tools" onClick={() => setMenu(null)}>
                <X size={20} strokeWidth={2} aria-hidden="true" />
              </button>
            </header>
            <div className="mm-body">
              <div className="ct-draw">
                <input className="ct-draw-search" type="search" placeholder="Search" aria-label="Search drawing tools" value={toolQuery} onChange={(e) => setToolQuery(e.target.value)} />
                {(() => {
                  const q = toolQuery.trim().toLowerCase();
                  const match = (t: { label: string }) => !q || t.label.toLowerCase().includes(q);
                  const tile = (t: { id: ToolId; label: string; pro?: boolean }) => {
                    const fav = favs.includes(t.id);
                    return (
                      <div key={t.id} className="ct-draw-tile">
                        <button type="button" className="ct-draw-pick" disabled={t.pro && !proReady} aria-pressed={tool === t.id} onClick={() => { chooseTool(t.id); setMenu(null); }}>
                          <ToolIcon id={t.id} size={26} />
                          <span>{t.label}</span>
                        </button>
                        <button type="button" className="ct-draw-star" aria-pressed={fav} aria-label={fav ? `Remove ${t.label} from favourites` : `Add ${t.label} to favourites`} onClick={() => toggleFav(t.id)}>
                          <Star size={16} strokeWidth={1.8} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  };
                  const favTools = orderedTools.filter((t) => favs.includes(t.id) && match(t));
                  const rest = orderedTools.filter((t) => !favs.includes(t.id) && match(t));
                  return (
                    <>
                      {favTools.length > 0 && (
                        <section aria-label="Favourites">
                          <h3 className="ct-draw-head">Favourites</h3>
                          <div className="ct-draw-grid">{favTools.map(tile)}</div>
                        </section>
                      )}
                      <section aria-label="All tools">
                        <h3 className="ct-draw-head">{favTools.length > 0 ? "More tools" : "All tools"}</h3>
                        <div className="ct-draw-grid">
                          {!q && (
                            <div className="ct-draw-tile">
                              <button type="button" className="ct-draw-pick" aria-pressed={tool === null} onClick={() => { pickTool(null); setMenu(null); }}>
                                <ToolIcon id="cursor" size={26} />
                                <span>Cursor</span>
                              </button>
                            </div>
                          )}
                          {rest.map(tile)}
                        </div>
                        {q && favTools.length + rest.length === 0 && <p className="ct-draw-none">No tools match.</p>}
                      </section>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Opened from the ⋯ menu: the same bottom sheet as the menu itself. */}
      {(menu === "list" || menu === "tf" || menu === "watch" || menu === "tab" || menu === "tree" || menu === "alerts" || (menu === "indicators" && compact)) && (
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut
        <div className={mmSheet ? "ct-sheet-back ct-back-mm" : "ct-sheet-back"} onClick={() => setMenu(null)}>
          {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut */}
          <div
            className={mmSheet ? (menu === "watch" || menu === "tab" ? "ct-sheet ct-sheet-mm ct-sheet-tall" : "ct-sheet ct-sheet-mm") : "ct-sheet"}
            role="dialog"
            aria-label={
              menu === "watch" ? "Watch list" : menu === "tab" ? (PANELS.find((p) => p.id === phoneTab)?.label ?? "List") : menu === "list" ? (list?.name ?? "Stocks") : menu === "tf" ? "Timeframe" : menu === "indicators" ? "Indicators" : menu === "tree" ? "Object tree" : menu === "alerts" ? "Alerts" : "More"
            }
            onClick={(e) => e.stopPropagation()}
          >
            {mmSheet && <span className="mm-grab" aria-hidden="true" />}
            {(menu === "indicators" || menu === "tree" || menu === "alerts") && (
              <header className="mm-head">
                <div className="mm-title">
                  <strong>{menu === "tree" ? "Object tree" : "Indicators"}</strong>
                </div>
                <button type="button" className="mm-close" aria-label={`Close ${menu === "tree" ? "object tree" : "indicators"}`} onClick={() => setMenu(null)}>
                  <X size={20} strokeWidth={2} aria-hidden="true" />
                </button>
              </header>
            )}
            {menu === "tab" && (
              <button type="button" className="ct-sheet-close mm-close" aria-label="Close list" onClick={() => setMenu(null)}>
                <X size={20} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
            {menu === "tf" && (
              <div className="ct-sheet-list">
                {tfs.map((v) => (
                  <button key={v} type="button" aria-current={tf === v ? "true" : undefined} onClick={() => { setMenu(null); setTf(v); }}>
                    <span>{v === "D" ? "1 day" : v === "W" ? "1 week" : v === "M" ? "1 month" : TF_NAME[v]}</span>
                    <span className="ct-sheet-state">{market ? TF_SHORT[v] : `1${v}`}</span>
                  </button>
                ))}
                {!market && (
                  <button type="button" disabled>
                    <span>4 hours</span>
                    <span className="ct-sheet-state">Needs intraday data</span>
                  </button>
                )}
              </div>
            )}
            {menu === "indicators" && compact && <div className="ct-ind-sheet">{indicatorItems}</div>}
            {menu === "alerts" && (
              <div className="ct-sheet-tree">
                <button type="button" className="button primary al-new" onClick={() => newAlert()}>
                  Create alert on {symbol}
                </button>
                {alertsPanel}
              </div>
            )}
            {menu === "tree" && (
              <div className="ct-sheet-tree">
                {objectTree}
              </div>
            )}
            {menu === "tab" && (
              <div className="ct-sheet-watch">
                {phoneTab === "markets" ? (
                  <MarketsGroup current={{ exchange, symbol }} onGo={goFromList} />
                ) : (
                  <TabPanel demo={demo} exchange={listExchange} tab={phoneTab} current={{ exchange, symbol }} onGo={goFromList} />
                )}
              </div>
            )}
            {menu === "watch" && (
              <div className="ct-sheet-watch">
                <button type="button" className="ct-sheet-close mm-close" aria-label="Close watch list" onClick={() => setMenu(null)}>
                  <X size={20} strokeWidth={2} aria-hidden="true" />
                </button>
                <WatchPanel
                  demo={demo}
                  exchange={listExchange}
                  current={{ exchange, symbol }}
                  onGo={(item, name, items) => {
                    setMenu(null);
                    goFromList(item, name, items);
                  }}
                />
              </div>
            )}
            {menu === "list" && list && (
              <>
                <p className="ct-sheet-title">
                  {list.name} · {list.items.length} stocks
                </p>
                <div className="ct-sheet-list ct-sheet-stocks">
                  {list.items.map((i, k) => (
                    <button
                      key={`${i.exchange}:${i.symbol}`}
                      type="button"
                      aria-current={k === at ? "true" : undefined}
                      ref={k === at ? (el) => el?.scrollIntoView({ block: "center" }) : undefined}
                      onClick={() => goTo(i)}
                    >
                      <span>{i.symbol}</span>
                      <span className="ct-sheet-state">{i.exchange}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {styleOf && (
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut
        <div className="sd-back" onClick={() => setStyleOf(null)}>
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- only stops clicks reaching the backdrop, or a mouse shortcut with a keyboard control inside */}
          <aside
            ref={styleSheet}
            className="sd"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sd-title"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="sd-head">
              <h2 id="sd-title">{PANEL_TITLES[styleOf]}</h2>
              <label className="sd-switch">
                <input type="checkbox" checked={prefs.panels[styleOf]} disabled={(styleOf === "rs" && !payload.rs) || (styleOf === "dvrs" && !payload.dvrs)} onChange={() => panel(styleOf)} />
                <span aria-hidden="true" />
                Show on chart
              </label>
              <button type="button" className="sd-close" ref={styleClose} aria-label="Close settings" onClick={() => setStyleOf(null)}>
                <X size={18} strokeWidth={2} aria-hidden="true" />
              </button>
            </header>
            <div className="sd-body sd-styles">
              {(
                <>
                  {groupsOf(styleOf).map(([group, fields]) => (
                    <section key={group} className="sd-group">
                      <h3>{group}</h3>
                      {fields.map((f) => {
                        const current = styles.colors[f.id] ?? fieldColor(palette(theme), f);
                        const on = f.toggle ? toggleOn(f.toggle) : null;
                        return (
                          <Fragment key={f.id}>
                          <div className="sd-row">
                            {on === null ? (
                              <span className="sd-label">{f.label}</span>
                            ) : (
                              <label className="sd-label sd-check">
                                <input type="checkbox" checked={on} onChange={() => flipToggle(f.toggle!)} />
                                {f.label}
                              </label>
                            )}
                            <ColorPicker value={current} label={f.label} onChange={(v) => setStyle(f.id, { color: v })} />
                            {f.width !== undefined ? (
                              f.dot ? (
                                <SizePicker value={styles.widths[f.id] ?? f.width} label={f.label} onChange={(w) => setStyle(f.id, { width: w })} />
                              ) : (
                                <WidthPicker value={styles.widths[f.id] ?? f.width} label={f.label} onChange={(w) => setStyle(f.id, { width: w })} />
                              )
                            ) : (
                              <span aria-hidden="true" />
                            )}
                          </div>
                          {/* The inside bar's own option, right under it. */}
                          {f.id === "cpInside" && (
                            <label className="sd-row sd-check sd-indent sd-sub">
                              <input type="checkbox" checked={prefs.boom.cpBreak} disabled={!prefs.boom.cpInside} onChange={() => boomOpt("cpBreak")} />
                              Mark the inside-bar breakout (IB↑)
                            </label>
                          )}
                          </Fragment>
                        );
                      })}
                      {styleOf === "pac" && group === "Structure (BOS / CHoCH)" && (
                        <>
                          {(
                            [
                              ["pacSwing", "Swing structure (solid lines)"],
                              ["pacInternal", "Internal structure (dashed lines)"],
                              ["pacExtremes", "Strong / weak high and low"],
                              ["pacPoints", "Swing points (HH / HL / LH / LL)"],
                            ] as const
                          ).map(([k, label]) => (
                            <label key={k} className="sd-row sd-check sd-indent">
                              <input type="checkbox" checked={prefs.boom[k]} onChange={() => boomOpt(k)} />
                              {label}
                            </label>
                          ))}
                        </>
                      )}
                      {styleOf === "pac" && group === "Fair value gaps" && (
                        <div className="sd-row cs-row">
                          <span className="sd-label">Show the latest</span>
                          <select className="sd-select" aria-label="Fair value gaps shown" value={prefs.boom.pacFvgCount ?? 5} onChange={(e) => changePrefs({ ...prefs, boom: { ...prefs.boom, pacFvgCount: Number(e.target.value) } })}>
                            {Array.from({ length: 10 }, (_, i) => i + 1).map((v) => (
                              <option key={v} value={v}>{v}</option>
                            ))}
                          </select>
                        </div>
                      )}
                      {styleOf === "pac" && group === "Order blocks" && (
                        <div className="sd-row cs-row">
                          <span className="sd-label">Show on each side</span>
                          <div className="cs-seg" role="radiogroup" aria-label="Order blocks on each side">
                            {[1, 2, 3, 5].map((v) => (
                              <button key={v} type="button" role="radio" aria-checked={prefs.boom.pacObCount === v} onClick={() => changePrefs({ ...prefs, boom: { ...prefs.boom, pacObCount: v } })}>
                                {v}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {styleOf === "boom" && group === "Moving averages" && (
                        <label className="sd-row sd-check sd-indent">
                          <input type="checkbox" checked={prefs.boom.emaCloud === true} onChange={() => boomOpt("emaCloud")} />
                          Clouds around EMA 10, 20 and 50
                        </label>
                      )}
                      {styleOf === "boom" && group === "Signals" && (
                        <>
                          <div className="sd-row cs-row">
                            <span className="sd-label">Momentum shape</span>
                            <div className="cs-seg" role="radiogroup" aria-label="Momentum mark shape">
                              {MARK_SHAPES.map(({ id, label }) => (
                                <button key={id} type="button" role="radio" aria-checked={(prefs.boom.momentumShape ?? "triangle") === id} aria-label={label} title={label} onClick={() => changePrefs({ ...prefs, boom: { ...prefs.boom, momentumShape: id } })}>
                                  <ShapeIcon shape={id} />
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="sd-row cs-row">
                            <span className="sd-label">Mark size</span>
                            <div className="cs-seg" role="radiogroup" aria-label="Mark size">
                              {[1, 2, 3].map((n) => (
                                <button key={n} type="button" role="radio" aria-checked={(prefs.boom.markSize ?? 1) === n} onClick={() => changePrefs({ ...prefs, boom: { ...prefs.boom, markSize: n } })}>
                                  {n}
                                </button>
                              ))}
                            </div>
                          </div>
                        </>
                      )}
                      {styleOf === "aura" && group === "LuxSuper" && (
                        <label className="sd-row sd-check sd-indent">
                          <input type="checkbox" checked={prefs.boom.auraGradient === true} onChange={() => changePrefs({ ...prefs, boom: { ...prefs.boom, auraGradient: !prefs.boom.auraGradient } })} />
                          Gradient fill
                        </label>
                      )}
                      {styleOf === "aura" && group === "LuxSuper" && (
                        <div className="sd-row cs-row">
                          <span className="sd-label">Offset</span>
                          <div className="cs-seg" role="radiogroup" aria-label="LuxSuper offset">
                            {[0, 1, 2, 3, 4, 5].map((v) => (
                              <button key={v} type="button" role="radio" aria-checked={(prefs.boom.auraOffset ?? 1) === v} onClick={() => changePrefs({ ...prefs, boom: { ...prefs.boom, auraOffset: v } })}>
                                {v}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {styleOf === "chan" && group === "Deviation channel" && (
                        <label className="sd-row sd-check sd-indent">
                          <input type="checkbox" checked={prefs.boom.channelExtend} onChange={() => boomOpt("channelExtend")} />
                          Extend right
                        </label>
                      )}
                    </section>
                  ))}
                  {styleOf === "cp" && (
                    <section className="sd-group">
                      <h3>Show</h3>
                      <div className="sd-row cs-row">
                        <span className="sd-label">Direction</span>
                        <div className="cs-seg" role="radiogroup" aria-label="Pattern direction">
                          {([false, true] as const).map((both) => (
                            <button key={String(both)} type="button" role="radio" aria-checked={prefs.boom.cpBoth === both} onClick={() => prefs.boom.cpBoth !== both && boomOpt("cpBoth")}>
                              {both ? "Both" : "Bullish"}
                            </button>
                          ))}
                        </div>
                      </div>
                      <label className="sd-row sd-check">
                        <input type="checkbox" checked={prefs.boom.cpContext} onChange={() => boomOpt("cpContext")} />
                        Only in context (at a pullback low / rally high)
                      </label>
                      <label className="sd-row sd-check">
                        <input type="checkbox" checked={prefs.boom.cpTiny} onChange={() => boomOpt("cpTiny")} />
                        Ignore tiny candles
                      </label>
                      <div className="sd-row cs-row">
                        <span className="sd-label">On the last</span>
                        <div className="cs-seg" role="radiogroup" aria-label="Show patterns on the last bars">
                          {[30, 60, 120, 0].map((v) => (
                            <button key={v} type="button" role="radio" aria-checked={prefs.boom.cpLast === v} onClick={() => changePrefs({ ...prefs, boom: { ...prefs.boom, cpLast: v } })}>
                              {v ? v : "All"}
                            </button>
                          ))}
                        </div>
                      </div>
                      <p className="sd-note">E engulfing: control flips. H hammer: buyers defend a level (S, its bearish mirror). IB inside bar in an uptrend (close above the 20-day average, 20 above 50): compression before expansion; IB↑ marks the breakout; a close below the box removes it. &quot;Both&quot; also shows inside bars in downtrends. DB double bottom: two similar lows with a neckline between; DB marks the close above the neckline, the faint line its target (the pattern&apos;s height above it); lighter while it waits. DT double top: the same upside down (two similar highs, the close below the neckline). VCP: in an uptrend, pullbacks that keep getting smaller (each depth shown) on drying volume; the dashed line is the pivot, BO the close above it (with volume when strong); &quot;VCP?&quot; while still forming.</p>
                    </section>
                  )}
                  {styleOf === "sqz" && (
                    <section className="sd-group">
                      <h3>Inputs</h3>
                      {(
                        [
                          ["length", "TTM Squeeze length", 1, 2, 200],
                          ["bb", "Bollinger Band std. multiplier", 0.1, 0.1, 10],
                          ["kc1", "Keltner Channel #1", 0.1, 0.1, 10],
                          ["kc2", "Keltner Channel #2", 0.1, 0.1, 10],
                          ["kc3", "Keltner Channel #3", 0.1, 0.1, 10],
                        ] as const
                      ).map(([k, label, step, min, max]) => (
                        <label key={k} className="sd-row cs-row">
                          <span className="sd-label">{label}</span>
                          <input
                            className="sd-num"
                            type="number"
                            inputMode="decimal"
                            step={step}
                            min={min}
                            max={max}
                            value={sqzIn[k]}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              if (!Number.isFinite(v) || e.target.value === "") return;
                              changePrefs({ ...prefs, sqzIn: cleanSqzIn({ ...sqzIn, [k]: v }) });
                            }}
                          />
                        </label>
                      ))}
                      <label className="sd-row sd-check">
                        <input type="checkbox" checked={sqzIn.alertStart} onChange={() => changePrefs({ ...prefs, sqzIn: { ...sqzIn, alertStart: !sqzIn.alertStart } })} />
                        Alert when a squeeze starts
                      </label>
                      <label className="sd-row sd-check">
                        <input type="checkbox" checked={sqzIn.alertFire} onChange={() => changePrefs({ ...prefs, sqzIn: { ...sqzIn, alertFire: !sqzIn.alertFire } })} />
                        Alert when a squeeze fires
                      </label>
                      <p className="sd-note">Alerts are saved now and go off once chart alerts arrive (the Alert button). Dots: orange high, red mid, black low compression, green no squeeze.</p>
                      <button type="button" className="sd-reset" onClick={() => changePrefs({ ...prefs, sqzIn: undefined })}>
                        Reset inputs
                      </button>
                    </section>
                  )}
                  {(styleOf === "tp" || styleOf === "tight") && <TightSettings lines={styleOf === "tp"} value={tightIn} onChange={(v) => changePrefs({ ...prefs, tightIn: v })} />}
                  {styleOf === "dvrs" && (
                    <section className="sd-group">
                      <h3>Average of the line</h3>
                      <div className="sd-row cs-row">
                        <span className="sd-label">Type</span>
                        <div className="cs-seg" role="radiogroup" aria-label="DVRS average type">
                          {(["ema", "sma"] as const).map((v) => (
                            <button key={v} type="button" role="radio" aria-checked={dvrsType === v} onClick={() => changePrefs({ ...prefs, boom: { ...prefs.boom, dvrsType: v } })}>
                              {v.toUpperCase()}
                            </button>
                          ))}
                        </div>
                      </div>
                      <label className="sd-row cs-row">
                        <span className="sd-label">Length</span>
                        <input
                          className="sd-num"
                          type="number"
                          inputMode="numeric"
                          min={2}
                          max={200}
                          key={dvrsLength}
                          defaultValue={dvrsLength}
                          onBlur={(e) => {
                            const v = Math.round(Number(e.target.value));
                            if (v >= 2 && v <= 200) changePrefs({ ...prefs, boom: { ...prefs.boom, dvrsLength: v } });
                            else e.target.value = String(dvrsLength);
                          }}
                          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                        />
                      </label>
                    </section>
                  )}
                  {styleOf === "dvrs" && (
                    <section className="sd-group">
                      <h3>Table</h3>
                      <label className="sd-row sd-check">
                        <input type="checkbox" checked={prefs.boom.dvrsScores} onChange={() => changePrefs({ ...prefs, boom: { ...prefs.boom, dvrsScores: !prefs.boom.dvrsScores } })} />
                        Trend Score (TS) and Momentum Score (MS)
                      </label>
                    </section>
                  )}
                  {(styleOf === "rs" || styleOf === "dvrs") && (
                    <section className="sd-group">
                      <h3>Compare with</h3>
                      <div className="sd-row cs-row">
                        <span className="sd-label">Index</span>
                        <select className="sd-select" aria-label={`${PANEL_NAMES[styleOf]} compares with`} value={prefs.rsBench ?? payload.benchmark ?? CHART_RS_BENCHMARKS[0].symbol} onChange={(e) => setRsBench(e.target.value)}>
                          {CHART_RS_BENCHMARKS.map((b) => (
                            <option key={b.symbol} value={b.symbol}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <p className="sd-note">Nifty 500 by default, the same for LuxRS and DVRS. Only this chart changes; the Strength list keeps its own benchmark.</p>
                      {styleOf === "dvrs" && (
                        <p className="sd-note">The line rises when the stock does better than the index: green above its average, red below. Green dot: RS new high. Blue ring around it: RS new high before the price. The latest value is the stock&apos;s RS Rating (1 to 99, against every stock); the box shows it over 1, 3, 6, 9 and 12 months. TS and MS are this line&apos;s own Trend and Momentum Scores, −100 to +100: TS from its distance to the average, the average&apos;s speed and its place in the 3-month range; MS from the strength of its recent moves. Green background: the line is above its average and the average is rising. Red: below, and falling.</p>
                      )}
                    </section>
                  )}
                  {styleOf === "boom" && (
                    <section className="sd-group">
                      <h3>Info table</h3>
                      <label className="sd-row sd-check">
                        <input type="checkbox" checked={prefs.boom.table} onChange={() => boomOpt("table")} />
                        Show the table
                      </label>
                      {TABLE_ROWS.map((row) => (
                        <label key={row.id} className="sd-row sd-check sd-indent">
                          <input type="checkbox" checked={prefs.boom.tableRows[row.id]} disabled={!prefs.boom.table} onChange={() => tableRowOpt(row.id)} />
                          {row.label}
                        </label>
                      ))}
                    </section>
                  )}
                </>
              )}
            </div>
            <footer className="sd-foot">
              <button type="button" className="button" onClick={() => resetStyles(styleOf)}>
                Reset to defaults
              </button>
              <button type="button" className="button primary" onClick={() => setStyleOf(null)}>
                Done
              </button>
            </footer>
          </aside>
        </div>
      )}


      {alertSeed && <AlertDialog demo={demo} seed={alertSeed} onClose={() => setAlertSeed(null)} onSaved={() => void loadAlerts()} />}
      {settingsOpen && (
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut
        <div className="sd-back cs-back" onClick={() => setSettingsOpen(false)}>
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- only stops clicks reaching the backdrop, or a mouse shortcut with a keyboard control inside */}
          <aside ref={settingsSheet} className="sd cs-sheet" role="dialog" aria-modal="true" aria-labelledby="cs-title" onClick={(e) => e.stopPropagation()}>
            <span className="mm-grab cs-grab" aria-hidden="true" />
            <header className="sd-head">
              <h2 id="cs-title">Chart settings</h2>
              <button type="button" className="sd-close" aria-label="Close chart settings" onClick={() => setSettingsOpen(false)}>
                <X size={18} strokeWidth={2} aria-hidden="true" />
              </button>
            </header>
            <div className="sd-body">
              <section className="sd-group">
                <h3>Appearance</h3>
                <div className="sd-row cs-row">
                  <span className="sd-label">Mode</span>
                  <div className="cs-seg" role="radiogroup" aria-label="Light or dark mode">
                    {(["light", "dark"] as const).map((t) => (
                      <button key={t} type="button" role="radio" aria-checked={theme === t} onClick={() => theme !== t && flipTheme()}>
                        {t === "light" ? <Sun size={15} strokeWidth={1.9} aria-hidden="true" /> : <Moon size={15} strokeWidth={1.9} aria-hidden="true" />}
                        {t === "light" ? "Light" : "Dark"}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
              <section className="sd-group">
                <h3>Events</h3>
                <div className="sd-row">
                  <label className="sd-label sd-check" title="E on results days, ≈E on the next expected one">
                    <input type="checkbox" checked={prefs.earnings !== false} onChange={() => changePrefs({ ...prefs, earnings: prefs.earnings === false ? undefined : false })} />
                    Earnings
                  </label>
                </div>
                <div className="sd-row">
                  <label className="sd-label sd-check" title="S on each split or bonus day, with its ratio (2:1 is two shares for one)">
                    <input type="checkbox" checked={prefs.splits !== false} onChange={() => changePrefs({ ...prefs, splits: prefs.splits === false ? undefined : false })} />
                    Splits and bonuses
                  </label>
                </div>
              </section>
              <section className="sd-group">
                <h3>Candles</h3>
                {prefs.panels.boom && <p className="sd-note">LuxBoom is on, so it colours the candles for now. Your colours here are kept and show when LuxBoom is off.</p>}
                <fieldset className="cs-candles">
                  {([["body", "Body"], ["border", "Borders"], ["wick", "Wick"]] as const).map(([k, label]) => {
                    const c = prefs.candles ?? defaultCandles(theme);
                    const set = (part: Partial<CandleColors["body"]>) => changePrefs({ ...prefs, candles: { ...c, [k]: { ...c[k], ...part } } });
                    return (
                      <div key={k} className="sd-row">
                        <label className="sd-label sd-check">
                          <input type="checkbox" checked={c[k].on} onChange={() => set({ on: !c[k].on })} />
                          {label}
                        </label>
                        <ColorPicker value={c[k].up} label={`${label} up`} onChange={(v) => set({ up: v.slice(0, 7) })} />
                        <ColorPicker value={c[k].down} label={`${label} down`} onChange={(v) => set({ down: v.slice(0, 7) })} />
                      </div>
                    );
                  })}
                  {prefs.candles && (
                    <button type="button" className="sd-reset" onClick={() => changePrefs({ ...prefs, candles: undefined })}>
                      Reset candle colours
                    </button>
                  )}
                </fieldset>
              </section>
              <section className="sd-group">
                <h3>Watermark</h3>
                <div className="sd-row">
                  <label className="sd-label sd-check">
                    <input type="checkbox" checked={prefs.boom.symbolMark} onChange={() => boomOpt("symbolMark")} />
                    Ticker and timeframe
                  </label>
                  <ColorPicker
                    value={prefs.boom.watermarkColor || `${theme === "dark" ? "#d1d4dc" : "#131722"}12`}
                    label="Watermark"
                    onChange={(v) => changePrefs({ ...prefs, boom: { ...prefs.boom, watermarkColor: v } })}
                  />
                  <span aria-hidden="true" />
                </div>
                <div className="sd-row cs-row">
                  <span className="sd-label">Position</span>
                  <div className="cs-seg" role="radiogroup" aria-label="Watermark position">
                    {WM_POS.map(([v, label]) => (
                      <button key={v} type="button" role="radio" aria-checked={prefs.boom.watermarkPos === v} aria-label={label} title={label} disabled={!prefs.boom.symbolMark} onClick={() => changePrefs({ ...prefs, boom: { ...prefs.boom, watermarkPos: v } })}>
                        <span className={`cs-pos cs-pos-${v}`} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="sd-row cs-row">
                  <span className="sd-label">Size</span>
                  <div className="cs-seg" role="radiogroup" aria-label="Watermark size">
                    {(["S", "M", "L", "XL"] as const).map((label, k) => (
                      <button key={label} type="button" role="radio" aria-checked={prefs.boom.watermarkSize === k + 1} disabled={!prefs.boom.symbolMark} onClick={() => changePrefs({ ...prefs, boom: { ...prefs.boom, watermarkSize: k + 1 } })}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
              {me?.isAdmin && !demo && (
                <section className="sd-group">
                  <h3>Everyone&apos;s defaults</h3>
                  <p className="sd-note">Your indicator colours and line thickness become the default for every member. Anyone who picked their own keeps theirs; &ldquo;Reset&rdquo; brings them back to yours.</p>
                  <button
                    type="button"
                    className="button"
                    onClick={async () => {
                      const res = await saveChartDefaultStyles(styles).catch(() => ({ ok: false, message: "Couldn't save the default colours." }));
                      toast(res.message, { tone: res.ok ? "ok" : "error" });
                    }}
                  >
                    Make my colours everyone&apos;s default
                  </button>
                </section>
              )}
              <section className="sd-group">
                <h3>Reset</h3>
                <p className="sd-note">Indicators, styles, the tool order, chart type, panel sizes and these settings go back to LuxBoom&apos;s defaults, on every device. Your drawings stay.</p>
                <button
                  type="button"
                  className={confirmReset ? "button cs-danger" : "button"}
                  onClick={async () => {
                    if (!confirmReset) {
                      setConfirmReset(true);
                      window.setTimeout(() => setConfirmReset(false), 4000);
                      return;
                    }
                    await resetSettings();
                    window.location.reload();
                  }}
                >
                  <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />
                  {confirmReset ? "Tap again to reset" : "Reset to default view"}
                </button>
              </section>
            </div>
          </aside>
        </div>
      )}

    </div>
  );
}

function Check({ on, onClick, children, strong, disabled }: { on: boolean; onClick: () => void; children: React.ReactNode; strong?: boolean; disabled?: boolean }) {
  return (
    <button type="button" role={strong ? "checkbox" : "menuitemcheckbox"} aria-checked={on} className={strong ? "ct-check strong" : "ct-check"} onClick={onClick} disabled={disabled}>
      <span className="ct-box" aria-hidden="true" />
      {children}
    </button>
  );
}

function StyleButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button type="button" className="ct-style-btn" aria-label={`${name} settings`} title={`${name} settings`} onClick={onClick}>
      <Settings2 size={15} strokeWidth={1.9} aria-hidden="true" />
    </button>
  );
}

/** The chart types, in the same icon set, size and stroke as the drawing toolbar. */
const WM_POS: [WatermarkPos, string][] = [
  ["tl", "Top left"],
  ["tr", "Top right"],
  ["c", "Centre"],
  ["bl", "Bottom left"],
  ["br", "Bottom right"],
];

/** Chart type icons: just the shapes (no axes). */
/** Replay speeds in bars per second, as TradingView offers them. */
const REPLAY_SPEEDS = [0.5, 1, 2, 3, 5];

/** An index's name ("Nifty 50") from its symbol. */
function benchName(sym: string | null): string {
  return CHART_RS_BENCHMARKS.find((b) => b.symbol === sym)?.name ?? (sym ?? "").replace(/^\^/, "");
}

/** "12 years" of candles in a payload. */
function symbolYears(p: ChartPayload): string {
  const t = p.candles.time;
  const y = t.length ? (t[t.length - 1] - t[0]) / (365.25 * 86_400_000) : 0;
  return y >= 1.5 ? `${Math.round(y)} years` : "all";
}

/** Chart-type icons, drawn like TradingView's: outlined candles with wicks. */
function KindIcon({ kind, size = 18 }: { kind: Kind; size?: number }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  // Line: a zig-zag.
  if (kind === "line") return <svg {...p}><path d="M3 17.5l5.5-6 4 3.5 8-8.5" /></svg>;
  // Bars: two sticks, each with its open on the left and its close on the right.
  if (kind === "bars") return <svg {...p}><path d="M8 4v16M4.5 15.5H8M8 8h3.5M17 3v14M13.5 13H17M17 6.5h3.5" /></svg>;
  // Volume candles: a thin candle beside a wide one.
  if (kind === "volume")
    return (
      <svg {...p}>
        <path d="M6 3.5v4M6 16.5v4M15.5 4v3M15.5 17v3.5" />
        <rect x="4.5" y="7.5" width="3" height="9" rx="0.6" />
        <rect x="11" y="7" width="9" height="10" rx="0.6" />
      </svg>
    );
  // Heikin Ashi: two candles stepping up, the second one higher and shorter.
  if (kind === "ha")
    return (
      <svg {...p}>
        <path d="M7.5 7v2.5M7.5 19.5V21M16.5 3v2.5M16.5 13.5V16" />
        <rect x="5" y="9.5" width="5" height="10" rx="0.6" />
        <rect x="14" y="5.5" width="5" height="8" rx="0.6" />
      </svg>
    );
  // Candles: two candles of the same width, one taller.
  return (
    <svg {...p}>
      <path d="M7.5 3v4M7.5 17v4M16.5 6v3M16.5 15v3" />
      <rect x="5" y="7" width="5" height="10" rx="0.6" />
      <rect x="14" y="9" width="5" height="6" rx="0.6" />
    </svg>
  );
}

/** A small picture of a Momentum mark shape, drawn the same way as on the chart. */
function ShapeIcon({ shape }: { shape: (typeof MARK_SHAPES)[number]["id"] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = 16 * dpr;
    cv.height = 16 * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 16, 16);
    ctx.fillStyle = getComputedStyle(cv).color;
    drawMarkShape(ctx, shape, 8, 14, 6);
  }, [shape]);
  return <canvas ref={ref} aria-hidden="true" style={{ width: 16, height: 16, display: "block" }} />;
}

/** ?debug=touch: records the next gestures, with a button to copy the log (for the owner to paste in). */
function debugTouchLog(chart: Chart, box: HTMLElement): () => void {
  type St = { getChartStore(): { getTimeScaleStore(): { _lastBarRightSideDiffBarCount: number; _totalBarSpace: number }; getTooltipStore(): { getCrosshair(): { x?: number } } } };
  const c = chart as unknown as St & { getDrawPaneById(id: string): { getAxisComponent(): { getRange(): { from: number; to: number } } } | null };
  const stop = startTouchLog(box, () => {
    const y = c.getDrawPaneById("candle_pane")?.getAxisComponent().getRange();
    const ts = c.getChartStore().getTimeScaleStore();
    return [+chart.getBarSpace().toFixed(3), +ts._lastBarRightSideDiffBarCount.toFixed(3), y ? +y.from.toFixed(2) : 0, y ? +y.to.toFixed(2) : 0, c.getChartStore().getTooltipStore().getCrosshair().x == null ? 0 : 1, Math.round(ts._totalBarSpace * 10) / 10];
  });
  const bar = document.createElement("div");
  bar.style.cssText = "position:fixed;left:8px;top:8px;z-index:9999;display:flex;gap:6px;font:13px system-ui";
  const btn = (label: string, fn: () => void) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.style.cssText = "padding:6px 10px;border-radius:8px;border:1px solid #888;background:#fff;color:#111";
    b.onclick = fn;
    bar.append(b);
    return b;
  };
  const copy = btn("Copy touch log", async () => {
    try {
      await navigator.clipboard.writeText(touchLogText());
      copy.textContent = "Copied ✓";
    } catch {
      copy.textContent = "Copy failed";
    }
  });
  btn("Clear", () => {
    clearTouchLog();
    copy.textContent = "Copy touch log";
  });
  document.body.append(bar);
  return () => {
    stop();
    bar.remove();
  };
}
