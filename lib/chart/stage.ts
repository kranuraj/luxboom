import "server-only";
// Stage analysis (Stan Weinstein's four stages), worked out on weekly candles whatever the chart's
// timeframe. Only the finished stages, lines and levels leave the server.
import { ema, sma, highest, lowest } from "./pine";
import type { Candles, Timeframe } from "./types";
import { toWeekly } from "./weekly";

const MA_LEN = 30; // weeks, simple average (as in Weinstein's book)
const SLOPE_LB = 4; // weeks
const FLAT = 0.75; // % move of the average over SLOPE_LB weeks that still counts as flat
const MIN_WEEKS = 6; // a stage lasts at least this long
const CONFIRM = 4; // weeks the average must stay flat to confirm a turn
const LOCK = 13; // weeks to build the Stage 1 / Stage 3 box
const BRK = 2; // % a weekly close must clear the box by
const BUF = 3; // % below a falling average for an early Stage 3 → 4
const RS_LEN = 52; // Mansfield relative strength, weeks
const VOL_LEN = 10; // weeks of average volume
const VOL_MULT = 2; // breakout-week volume vs that average
const LATE_DIST = 25; // % above the average: a Stage 2 this stretched is late (risky to start)
const LATE_AGE = 30; // weeks into Stage 2 after which fading RS marks it late
const CONT_NEAR = 5; // % from the average that counts as a pullback to it
const CONT_HIGH = 8; // weeks of highs a continuation breakout clears
const CONT_VOL = 1.5; // its volume vs the average
const HOLD = 4; // weeks above the box with a rising average that also confirm a breakout made on light volume

type Week = { late: boolean[]; cont: boolean[]; rs: number[]; ma: number[]; slope: number[]; stage: number[]; age: number[]; volBreak: boolean[]; volRat: number[]; dist: number[]; boxHi: number[]; boxLo: number[] };

/** The stage engine on weekly candles (the Pine indicator's rules, bar by bar). */
export function stageWeekly(w: Candles, bench: number[] | null = null, useEma = false): Week {
  const n = w.close.length;
  const ma = useEma ? ema(w.close, MA_LEN) : sma(w.close, MA_LEN);
  const avg = sma(w.volume, VOL_LEN);
  const hi26 = highest(w.high, 26);
  const lo26 = lowest(w.low, 26);
  // Mansfield relative strength: (price ÷ index) against its own 52-week average, in %.
  const ratio = bench ? w.close.map((c, i) => (bench[i] > 0 ? c / bench[i] : NaN)) : w.close.map(() => NaN);
  const ratioAvg = sma(ratio, RS_LEN);
  const rs = ratio.map((r, i) => (r / ratioAvg[i] - 1) * 100);
  const out: Week = { late: [], cont: [], rs, ma, slope: [], stage: [], age: [], volBreak: [], volRat: [], dist: [], boxHi: [], boxLo: [] };
  let stage = 0, age = 0, notUp = 0, notDown = 0;
  let above = 0; // weeks in a row closing above the Stage 1 / 3 box (by the buffer)
  let peak = NaN, trough = NaN, sinceTrough = 0, hiSinceTrough = NaN, boxHi = NaN, boxLo = NaN;
  for (let i = 0; i < n; i++) {
    const close = w.close[i], high = w.high[i], low = w.low[i], m = ma[i];
    const prevMa = i >= SLOPE_LB ? ma[i - SLOPE_LB] : NaN;
    const slope = ((m - prevMa) / prevMa) * 100;
    const avgVol = i > 0 ? avg[i - 1] : NaN;
    const volRat = avgVol > 0 ? w.volume[i] / avgVol : NaN;
    notUp = slope <= FLAT ? notUp + 1 : 0;
    notDown = slope >= -FLAT ? notDown + 1 : 0;
    const mature = age >= MIN_WEEKS;
    const maNotDn = slope >= -FLAT;
    const maDn = slope < -FLAT;
    // A breakout out of a box counts with volume (Weinstein: at least twice the average), or when price
    // holds above the box for several weeks on a rising average (a quiet but real breakout).
    const clears = (stage === 1 || stage === 3) && close > boxHi * (1 + BRK / 100);
    above = clears ? above + 1 : 0;
    const confirmed = volRat >= VOL_MULT || (above >= HOLD && slope > FLAT);
    let s = stage;
    if (!Number.isFinite(slope)) s = 0;
    else if (stage === 0) s = close > m && slope > FLAT ? 2 : close < m && maDn ? 4 : close < m ? 1 : 3;
    else if (stage === 1 && mature) {
      if (clears && close > m && maNotDn && confirmed) s = 2;
      else if (close < boxLo * (1 - BRK / 100)) s = 4;
    } else if (stage === 2 && mature && notUp >= CONFIRM) s = 3;
    else if (stage === 3 && mature) {
      if (clears && close > m && maNotDn && confirmed) s = 2;
      else if ((age > LOCK && close < boxLo * (1 - BRK / 100)) || (maDn && close < m * (1 - BUF / 100) && close < boxLo)) s = 4;
    } else if (stage === 4 && mature && notDown >= CONFIRM && sinceTrough >= CONFIRM) s = 1;

    const prev = stage;
    const volBreak = (prev === 1 || prev === 3) && s === 2 && volRat >= VOL_MULT;
    age = s === prev ? age + 1 : 1;
    if (s !== prev) above = 0;
    stage = s;

    if (s !== prev) {
      if (s === 2) {
        peak = prev === 0 ? hi26[i] : high;
        boxHi = boxLo = NaN;
      } else if (s === 3) {
        boxHi = prev === 0 ? hi26[i] : Number.isNaN(peak) ? high : peak;
        boxLo = prev === 0 ? lo26[i] : low;
      } else if (s === 4) {
        trough = prev === 0 ? lo26[i] : low;
        sinceTrough = 0;
        hiSinceTrough = high;
        boxHi = boxLo = NaN;
      } else if (s === 1) {
        boxLo = prev === 0 ? lo26[i] : Number.isNaN(trough) ? low : trough;
        boxHi = prev === 0 ? hi26[i] : Number.isNaN(hiSinceTrough) ? high : Math.max(hiSinceTrough, high);
      }
    } else if (s === 2) peak = Math.max(peak, high);
    else if (s === 4) {
      if (low < trough) {
        trough = low;
        sinceTrough = 0;
        hiSinceTrough = high;
      } else {
        sinceTrough += 1;
        hiSinceTrough = Math.max(hiSinceTrough, high);
      }
    } else if (s === 3 && age <= LOCK) boxLo = Math.min(boxLo, low);
    else if (s === 1 && age <= LOCK) boxHi = Math.max(boxHi, high);

    // Weinstein's finer points inside Stage 2:
    // late: price far above the average, or a long advance whose relative strength is fading.
    const rsFading = i >= 13 && rs[i] < rs[i - 13];
    out.late.push(s === 2 && (((close - m) / m) * 100 >= LATE_DIST || (age >= LATE_AGE && rsFading)));
    // continuation: in a healthy Stage 2, a pullback to the rising average, then a close above the last
    // weeks' highs on good volume (his second, lower-risk entry).
    let nearMa = false;
    for (let k = Math.max(0, i - 6); k < i; k++) if (w.low[k] <= ma[k] * (1 + CONT_NEAR / 100)) nearMa = true;
    let prevHigh = -Infinity;
    for (let k = Math.max(0, i - CONT_HIGH); k < i; k++) prevHigh = Math.max(prevHigh, w.high[k]);
    const lastCont = out.cont.lastIndexOf(true);
    out.cont.push(s === 2 && prev === 2 && age >= 4 && slope > FLAT && nearMa && close > prevHigh && volRat >= CONT_VOL && (lastCont < 0 || i - lastCont >= 6));
    out.slope.push(slope);
    out.stage.push(s);
    out.age.push(age);
    out.volBreak.push(volBreak);
    out.volRat.push(volRat);
    out.dist.push(((close - m) / m) * 100);
    out.boxHi.push(s === 1 || s === 3 ? boxHi : NaN);
    out.boxLo.push(s === 1 || s === 3 ? boxLo : NaN);
  }
  return out;
}

/** Monday-based week key, the same one toWeekly uses (the week's Friday, in days). */
function weekKey(t: number): number {
  const day = Math.floor(t / 86_400_000);
  const dow = (new Date(t).getUTCDay() + 6) % 7;
  return day + ((4 - dow + 7) % 7);
}

export type StageResult = {
  /** Stage per chart bar ("0" before there is enough history, then "1"–"4"). */
  code: string;
  /** The weekly average on the chart's bars, and its direction per bar: u(p), d(own), f(lat). */
  ma: (number | null)[];
  dir: string;
  /** The Stage 1 / Stage 3 box. */
  hi: (number | null)[];
  lo: (number | null)[];
  /** [bar, new stage, on breakout volume, relative strength below zero]. */
  changes: [number, number, boolean, boolean][];
  /** Inside Stage 2: [bar, "C"] a continuation entry, [bar, "L"] the start of a late stretch. */
  marks: [number, "C" | "L"][];
  table: { late: boolean; index: number | null; rsWeak: boolean; stage: number; weeks: number; slope: number | null; dist: number | null; boxLo: number | null; boxHi: number | null; rs: number | null; volRat: number | null };
};

const fin = (v: number): number | null => (Number.isFinite(v) ? Number(v.toPrecision(7)) : null);

/**
 * Stage analysis for a chart: weekly results from the daily candles, shown on each bar of the chart's
 * timeframe (a day shows its week; a month shows its last week).
 */
export function stageAnalysis(daily: Candles, chart: Candles, tf: Timeframe, bench: number[] | null): StageResult | null {
  if (tf !== "D" && tf !== "W" && tf !== "M") return null;
  const w = toWeekly(daily);
  if (w.close.length < 2) return null;
  const wb = bench && bench.length === daily.close.length ? toWeekly({ ...daily, close: bench, open: bench, high: bench, low: bench }).close : null;
  const r = stageWeekly(w, wb);
  const keys = w.time.map(weekKey);
  const byKey = new Map(keys.map((k, i) => [k, i]));
  // A day or a week shows its week; a month (dated by its last trading day) shows its last week.
  const weekOf = chart.time.map((t) => byKey.get(weekKey(t)) ?? -1);
  const pick = <T,>(a: T[], k: number, none: T) => (k >= 0 ? a[k] : none);
  const code = weekOf.map((k) => String(pick(r.stage, k, 0))).join("");
  const dir = weekOf.map((k) => {
    const s = pick(r.slope, k, NaN);
    return !Number.isFinite(s) ? " " : s > FLAT ? "u" : s < -FLAT ? "d" : "f";
  }).join("");
  const changes: [number, number, boolean, boolean][] = [];
  for (let i = 1; i < weekOf.length; i++) {
    const a = Number(code[i - 1]), b = Number(code[i]);
    if (b !== a && a !== 0 && b !== 0) changes.push([i, b, weekOf[i] >= 0 && r.volBreak[weekOf[i]], weekOf[i] >= 0 && r.rs[weekOf[i]] < 0]);
  }
  // The first bar of each week with a mark.
  const marks: [number, "C" | "L"][] = [];
  for (let i = 0; i < weekOf.length; i++) {
    const k = weekOf[i];
    if (k < 0 || (i > 0 && weekOf[i - 1] === k)) continue;
    if (r.cont[k]) marks.push([i, "C"]);
    if (r.late[k] && !(k > 0 && r.late[k - 1])) marks.push([i, "L"]);
  }
  // The market's own stage (Weinstein: check the forest before the trees), from the index's weekly closes.
  let index: number | null = null;
  if (wb) {
    const iw = { time: w.time, open: wb, high: wb, low: wb, close: wb, volume: wb.map(() => 0) };
    const st = stageWeekly(iw).stage;
    index = st[st.length - 1] || null;
  }
  const last = w.close.length - 1;
  return {
    marks,
    code,
    ma: weekOf.map((k) => fin(pick(r.ma, k, NaN))),
    dir,
    hi: weekOf.map((k) => fin(pick(r.boxHi, k, NaN))),
    lo: weekOf.map((k) => fin(pick(r.boxLo, k, NaN))),
    changes,
    table: {
      stage: r.stage[last],
      weeks: r.age[last],
      slope: fin(r.slope[last]),
      dist: fin(r.dist[last]),
      boxLo: fin(r.boxLo[last]),
      boxHi: fin(r.boxHi[last]),
      rs: fin(r.rs[last]),
      rsWeak: r.stage[last] === 2 && r.rs[last] < 0,
      late: r.late[last],
      index,
      volRat: fin(r.volRat[last]),
    },
  };
}
