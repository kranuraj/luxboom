// The RT (retest) tab: what the scanner writes to retests / retests_weekly (scanner/retest.py).
import { createClient } from "@/lib/supabase/client";
import { parseOrder } from "@/lib/ema";
import type { Exchange, Timeframe } from "@/lib/types";

export type RtStatus = "retesting" | "bounced";

export type RtRow = {
  id: string;
  symbol: string;
  name: string;
  breakoutDate: string;
  dotDate: string | null;
  /** The latest retest candle. */
  touchDate: string | null;
  status: RtStatus;
  /** First close above the retest candle's high. */
  bounceDate: string | null;
  /** The EMA the retest reached: 10 or 20 (20 when both). */
  ema: 10 | 20;
  /** The price to close above (the retest high, or the breakout candle's high while inside it). */
  trigger: number | null;
  /** The GD candle's low, and its distance from the latest close (%). */
  stop: number | null;
  riskPct: number | null;
  /** Latest close vs the 10 / 20 EMA (%). */
  dist10: number | null;
  dist20: number | null;
  /** Candles since the breakout, all inside the breakout candle (0 when not). */
  insideCount: number;
  /** The latest candle is inside the one before. */
  insideBar: boolean;
  close: number | null;
  rsi: number | null;
  /** ADR % from daily candles (null before supabase/adr-columns.sql). */
  adrPct: number | null;
  rvol: number | null;
  emaOrder: number[];
  /** Tightness 0–100 (higher = tighter; null before the scanner has it), and its parts on the latest candle. */
  tight: number | null;
  nr7: boolean;
  squeeze: boolean;
  dryUp: boolean;
  pocketPivot: boolean;
  /** Last 3 closes, high to low (%); 5-day ÷ 20-day average range; volume ÷ its 20-day average. */
  spread3: number | null;
  rangeRatio: number | null;
  volRatio: number | null;
};

/** Tight filter: a score of at least this. */
export const TIGHT_MIN = 60;

export const RT_WINDOW = 15;

const num = (v: unknown) => (v == null ? null : Number(v));

type DbRow = {
  symbol: string;
  name: string | null;
  breakout_date: string;
  dot_date: string | null;
  touch_date: string | null;
  status: RtStatus;
  bounce_date: string | null;
  ema: number | null;
  trigger: number | null;
  stop: number | null;
  risk_pct: number | null;
  dist10: number | null;
  dist20: number | null;
  inside_count: number | null;
  inside_bar: boolean | null;
  close: number | null;
  rsi: number | null;
  adr_pct?: number | null;
  rvol: number | null;
  ema_order: string | null;
  tight?: number | null;
  nr7?: boolean | null;
  squeeze?: boolean | null;
  dry_up?: boolean | null;
  pocket_pivot?: boolean | null;
  spread3?: number | null;
  range_ratio?: number | null;
  vol_ratio?: number | null;
};

function toRow(r: DbRow): RtRow {
  return {
    id: `${r.symbol}-${r.breakout_date}`,
    symbol: r.symbol,
    name: r.name ?? r.symbol,
    breakoutDate: r.breakout_date,
    dotDate: r.dot_date,
    touchDate: r.touch_date,
    status: r.status === "bounced" ? "bounced" : "retesting",
    bounceDate: r.bounce_date,
    ema: r.ema === 20 ? 20 : 10,
    trigger: num(r.trigger),
    stop: num(r.stop),
    riskPct: num(r.risk_pct),
    dist10: num(r.dist10),
    dist20: num(r.dist20),
    insideCount: Number(r.inside_count ?? 0),
    insideBar: Boolean(r.inside_bar),
    close: num(r.close),
    rsi: num(r.rsi),
    adrPct: num(r.adr_pct),
    rvol: num(r.rvol),
    emaOrder: parseOrder(r.ema_order),
    tight: r.tight == null ? null : Number(r.tight),
    nr7: Boolean(r.nr7),
    squeeze: Boolean(r.squeeze),
    dryUp: Boolean(r.dry_up),
    pocketPivot: Boolean(r.pocket_pivot),
    spread3: num(r.spread3),
    rangeRatio: num(r.range_ratio),
    volRatio: num(r.vol_ratio),
  };
}

/** Latest retests for an exchange, newest retest first. */
export async function fetchRetests(exchange: Exchange, timeframe: Timeframe, demo: boolean): Promise<RtRow[]> {
  if (demo) return sampleRetests(timeframe);
  const { data, error } = await createClient()
    .from(timeframe === "W" ? "retests_weekly" : "retests")
    .select("*")
    .eq("exchange", exchange)
    .order("touch_date", { ascending: false })
    .order("symbol", { ascending: true })
    .limit(1000);
  if (error) throw error;
  const rows = ((data ?? []) as DbRow[]).map(toRow);
  return withSignalAdr(exchange, rows);
}

/**
 * ADR % for rows that don't carry it (before supabase/adr-columns.sql, or rows written before it):
 * the same value the GD and GD Breakout tabs show, from the stock's signal rows.
 */
async function withSignalAdr(exchange: Exchange, rows: RtRow[]): Promise<RtRow[]> {
  const missing = [...new Set(rows.filter((r) => r.adrPct === null).map((r) => r.symbol))];
  if (!missing.length) return rows;
  const adr = new Map<string, number>();
  const db = createClient();
  for (let i = 0; i < missing.length; i += 200) {
    const { data, error } = await db
      .from("signals")
      .select("symbol, adr_pct, scanned_at")
      .eq("exchange", exchange)
      .in("symbol", missing.slice(i, i + 200))
      .not("adr_pct", "is", null)
      .order("scanned_at", { ascending: false });
    if (error) return rows;
    for (const r of (data ?? []) as { symbol: string; adr_pct: number | string }[]) if (!adr.has(r.symbol)) adr.set(r.symbol, Number(r.adr_pct));
  }
  return rows.map((r) => (r.adrPct === null && adr.has(r.symbol) ? { ...r, adrPct: adr.get(r.symbol)! } : r));
}

/** Demo data: made-up retests (the same on every load). */
export function sampleRetests(timeframe: Timeframe): RtRow[] {
  const base: [string, string, RtStatus, 10 | 20, number, number, boolean][] = [
    ["BEL", "Bharat Electronics", "retesting", 10, 312.4, 0, false],
    ["HAL", "Hindustan Aeronautics", "bounced", 20, 4734.7, 0, false],
    ["SUNPHARMA", "Sun Pharmaceutical", "retesting", 20, 1871.8, 3, true],
    ["IRCON", "Ircon International", "retesting", 10, 211.2, 2, true],
    ["ABB", "ABB India", "bounced", 10, 7555.5, 0, false],
    ["PERSISTENT", "Persistent Systems", "retesting", 20, 5505.5, 0, true],
    ["CUMMINSIND", "Cummins India", "bounced", 20, 3632.4, 0, false],
    ["TITAN", "Titan Company", "retesting", 10, 3707.7, 4, false],
  ];
  const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  return base
    .filter((_, i) => timeframe === "D" || i % 2 === 0)
    .map(([symbol, name, status, ema, close, inside, bar], i) => ({
      id: `${symbol}-${i}`,
      symbol,
      name,
      breakoutDate: day(4 + i),
      dotDate: day(9 + i),
      touchDate: day(1 + (i % 3)),
      status,
      bounceDate: status === "bounced" ? day(0) : null,
      ema,
      trigger: Math.round(close * 1.024 * 10) / 10,
      stop: Math.round(close * 0.93 * 10) / 10,
      riskPct: -7 + (i % 3),
      dist10: ema === 10 ? 0.6 + i * 0.2 : -0.8,
      dist20: ema === 20 ? 0.4 + i * 0.1 : 2.4 + i * 0.3,
      insideCount: inside,
      insideBar: bar,
      close,
      rsi: 54 + i * 2,
      adrPct: [6.4, 2.6, 4.1, 9.2, 1.7, 5.3, 3.4, 7.8][i % 8],
      rvol: 0.7 + (i % 4) * 0.2,
      emaOrder: i % 3 === 2 ? [10, 20, 200, 50] : [10, 20, 50, 200],
      tight: [78, 34, 86, 64, 22, 71, 41, 55][i],
      nr7: [true, false, true, false, false, true, false, false][i],
      squeeze: [true, false, true, true, false, false, false, true][i],
      dryUp: [true, false, true, true, false, true, false, false][i],
      pocketPivot: [false, true, false, false, true, false, false, false][i],
      spread3: [0.9, 3.4, 0.6, 1.3, 4.1, 1.1, 2.8, 1.9][i],
      rangeRatio: [0.52, 0.94, 0.48, 0.66, 1.1, 0.58, 0.88, 0.71][i],
      volRatio: [0.48, 1.6, 0.42, 0.61, 1.9, 0.55, 1.1, 0.8][i],
    }));
}
