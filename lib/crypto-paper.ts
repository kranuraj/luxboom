// Crypto paper trading (Admin → Lab): one fixed rule on Bitcoin and Ethereum with pretend money. Every
// trade is worked out from Binance's public daily prices and the fixed start date below, so nothing is
// stored, no order is ever placed and past trades can't be edited. Changing the rule or the start
// date changes the whole record: start a new one instead.
export const PAPER_START = Date.UTC(2026, 11, 24); // 24 Dec 2026, 5:30 am IST
export const PAPER_COINS = [
  { pair: "BTCUSDT", name: "Bitcoin" },
  { pair: "ETHUSDT", name: "Ethereum" },
] as const;
export const PAPER = {
  /** In while the last finished daily close is above its average over this many days. */
  days: 50,
  /** Pretend rupees per coin. */
  cash: 100_000,
  /** Cost of each buy or sell. */
  fee: 0.001,
  /** Estimated Indian tax on each winning trade (30% + 4% cess); losses can't be set off. */
  tax: 0.312,
} as const;
const DAY = 86_400_000;

/** Daily candles, oldest first; the last one may still be forming. */
export type Days = { time: number[]; open: number[]; close: number[] };
export type PaperTrade = { bought: number; buy: number; sold: number | null; sell: number; ret: number };
export type PaperRun = {
  /** False until the first day of the record. */
  started: boolean;
  /** What the rule says after the last finished day. */
  above: boolean;
  price: number;
  average: number;
  value: number;
  ret: number;
  hold: number;
  worst: number;
  afterTax: number;
  trades: PaperTrade[];
};

export function paperRun(c: Days, start: number, now: number): PaperRun | null {
  const n = c.time.length;
  const { days, cash, fee, tax } = PAPER;
  const average = (i: number) => {
    if (i < days - 1) return NaN;
    let s = 0;
    for (let k = i - days + 1; k <= i; k++) s += c.close[k];
    return s / days;
  };
  // The last finished day: only its close (never the forming day's) decides anything.
  let done = n - 1;
  while (done >= 0 && c.time[done] + DAY > now) done--;
  if (done < days - 1) return null;
  const from = c.time.findIndex((t) => t >= start);
  if (from >= 0 && from < days) return null; // not enough days before the start

  let money: number = cash; // when out
  let coins = 0;
  let taxed = 1;
  let peak: number = cash;
  let worst = 0;
  const trades: PaperTrade[] = [];
  const growth = (t: PaperTrade) => (t.sell / t.buy) * (1 - fee) * (t.sold === null ? 1 : 1 - fee) - 1;
  for (let i = from < 0 ? n : from; i < n; i++) {
    // Decided on the day before's close, traded at this day's open.
    const want = c.close[i - 1] > average(i - 1);
    if (want && !coins) {
      coins = (money * (1 - fee)) / c.open[i];
      money = 0;
      trades.push({ bought: c.time[i], buy: c.open[i], sold: null, sell: c.close[i], ret: 0 });
    } else if (!want && coins) {
      money = coins * c.open[i] * (1 - fee);
      coins = 0;
      const t = trades[trades.length - 1];
      Object.assign(t, { sold: c.time[i], sell: c.open[i] });
      const g = growth(t);
      taxed *= 1 + (g > 0 ? g * (1 - tax) : g);
    }
    const value = coins ? coins * c.close[i] : money;
    peak = Math.max(peak, value);
    worst = Math.max(worst, 1 - value / peak);
  }
  const open = trades.at(-1)?.sold === null ? trades.at(-1)! : null;
  if (open) open.sell = c.close[n - 1];
  for (const t of trades) t.ret = growth(t) * 100;
  const g = open ? growth(open) : 0;
  const value = coins ? coins * c.close[n - 1] : money;
  return {
    started: from >= 0,
    above: c.close[done] > average(done),
    price: c.close[n - 1],
    average: average(done),
    value,
    ret: (value / cash - 1) * 100,
    hold: from >= 0 ? ((c.close[n - 1] / c.open[from]) * (1 - fee) - 1) * 100 : 0,
    worst: worst * 100,
    afterTax: (taxed * (1 + (g > 0 ? g * (1 - tax) : g)) - 1) * 100,
    trades,
  };
}
