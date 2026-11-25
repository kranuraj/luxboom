import "server-only";
import type { Candles } from "./types";

/** Daily candles as weekly ones (Saturday to Friday, as scan.py's weekly()), each dated by its last
 * trading day. The current week is a provisional candle until Friday's close. */
export function toWeekly(d: Candles): Candles {
  const out: Candles = { time: [], open: [], high: [], low: [], close: [], volume: [] };
  let key = NaN;
  for (let i = 0; i < d.time.length; i++) {
    const day = Math.floor(d.time[i] / 86_400_000);
    const dow = (new Date(d.time[i]).getUTCDay() + 6) % 7; // Monday = 0
    const friday = day + ((4 - dow + 7) % 7);
    const last = out.time.length - 1;
    if (friday !== key) {
      key = friday;
      out.time.push(d.time[i]);
      out.open.push(d.open[i]);
      out.high.push(d.high[i]);
      out.low.push(d.low[i]);
      out.close.push(d.close[i]);
      out.volume.push(d.volume[i]);
    } else {
      out.time[last] = d.time[i];
      out.high[last] = Math.max(out.high[last], d.high[i]);
      out.low[last] = Math.min(out.low[last], d.low[i]);
      out.close[last] = d.close[i];
      out.volume[last] += d.volume[i];
    }
  }
  return out;
}

/** Daily candles as monthly ones (calendar months), each dated by its last trading day. The current
 * month is a provisional candle until the month ends. */
export function toMonthly(d: Candles): Candles {
  const out: Candles = { time: [], open: [], high: [], low: [], close: [], volume: [] };
  let key = "";
  for (let i = 0; i < d.time.length; i++) {
    const month = new Date(d.time[i]).toISOString().slice(0, 7);
    const last = out.time.length - 1;
    if (month !== key) {
      key = month;
      out.time.push(d.time[i]);
      out.open.push(d.open[i]);
      out.high.push(d.high[i]);
      out.low.push(d.low[i]);
      out.close.push(d.close[i]);
      out.volume.push(d.volume[i]);
    } else {
      out.time[last] = d.time[i];
      out.high[last] = Math.max(out.high[last], d.high[i]);
      out.low[last] = Math.min(out.low[last], d.low[i]);
      out.close[last] = d.close[i];
      out.volume[last] += d.volume[i];
    }
  }
  return out;
}
