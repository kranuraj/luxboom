import { addDays } from "@/lib/dates";

// Results days and IPOs (scanner/market_calendar.py), as Today and its own page show them.
export type ResultDay = { symbol: string; name: string; day: string };
export type Ipo = {
  symbol: string;
  name: string;
  sme: boolean;
  open: string;
  close: string;
  price: number[];
  /** The listing day; null when it is late and NSE hasn't said. */
  lists: string | null;
  /** False: worked out from the closing day, not yet given by NSE. */
  sure: boolean;
} & IpoFacts;
/** What an IPO's page adds; each is missing when NSE or the prospectus doesn't say it clearly. */
export type IpoFacts = {
  /** The company's line of business. */
  kind?: string | null;
  /** Shares in one lot. */
  lot?: number | null;
  /** Crore of new shares, and crore sold by today's holders. */
  size?: [number, number] | null;
  /** Times subscribed on both exchanges: institutions, large investors, small investors, the whole issue. */
  bids?: { q?: number; n?: number; r?: number; t: number } | null;
  /** The last three full years, crore; the last year's net worth and borrowings, and earnings per share. */
  fin?: { y: number[]; sales: number[]; profit: number[]; worth: number | null; debt: number | null; eps: number | null } | null;
  /** NSE has the prospectus. */
  doc?: boolean | null;
};
/** Results are in order of how much the stock trades. */
export type Calendar = { asOf: string; results: ResultDay[]; ipos: Ipo[] };
export type CalendarRow = { as_of: string; results: [string, string, string, number | null][]; ipos: ({ s: string; n: string; sme: boolean; open: string; close: string; price: number[]; lists: string | null; sure: boolean } & IpoFacts)[] };

const STALE_DAYS = 4;
/** "Oswal Cables Limited" → "Oswal Cables". */
const short = (name: string) => name.replace(/[\s,]+(limited|ltd\.?)$/i, "");

/** The stored row for members; null when it is too old to trust. */
export function toCalendar(row: CalendarRow, now = Date.now()): Calendar | null {
  if (now - Date.parse(row.as_of) > STALE_DAYS * 86_400_000) return null;
  return {
    asOf: row.as_of,
    results: row.results.map(([symbol, name, day]) => ({ symbol, name: short(name), day })),
    ipos: row.ipos.map((i) => ({ symbol: i.s, name: short(i.n), sme: i.sme, open: i.open, close: i.close, price: i.price, lists: i.lists, sure: i.sure, kind: i.kind, lot: i.lot, size: i.size, bids: i.bids, fin: i.fin, doc: i.doc })),
  };
}

/** Results from today on, within `days`; the member's own stocks first, then the most traded. */
export function resultsAhead(results: ResultDay[], today: string, days: number, mine: (symbol: string) => boolean): ResultDay[] {
  const last = addDays(today, days - 1);
  const all = results.filter((r) => r.day >= today && r.day <= last);
  return [...all.filter((r) => mine(r.symbol)), ...all.filter((r) => !mine(r.symbol))];
}

export type Stage = "today" | "listing" | "open" | "soon";
/** Where an IPO stands; null once it has listed. */
export function stageOf(i: Ipo, today: string): Stage | null {
  if (i.lists === today) return "today";
  if (i.lists && i.lists < today) return null;
  return today < i.open ? "soon" : today <= i.close ? "open" : "listing";
}

/** "₹100–106"; "₹81". */
export const band = (p: number[]) => (p.length ? `₹${p.map((v) => v.toLocaleString("en-IN")).join("–")}` : "");

const F_DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
/** "Today", "Tomorrow", or "Mon 28 Dec". */
export function comingDay(ymd: string, today: string): string {
  if (ymd === today) return "Today";
  return ymd === addDays(today, 1) ? "Tomorrow" : F_DAY.format(new Date(`${ymd}T00:00:00Z`)).replace(",", "");
}

/** Sample data: real stocks on made-up days, and made-up companies. */
export function sampleCalendar(today: string): Calendar {
  const on = (n: number) => {
    let d = today;
    for (let left = n; left > 0; ) {
      d = addDays(d, 1);
      if (new Date(`${d}T00:00:00Z`).getUTCDay() % 6) left--;
    }
    return d;
  };
  const r = (symbol: string, name: string, n: number): ResultDay => ({ symbol, name, day: on(n) });
  const ipo = (symbol: string, name: string, sme: boolean, open: string, close: string, price: number[], lists: string, sure = false, facts: IpoFacts = {}): Ipo => ({ symbol, name, sme, open, close, price, lists, sure, ...facts });
  const y = Number(today.slice(0, 4));
  const years = [y - 2, y - 1, y];
  return {
    asOf: `${today}T02:33:00Z`,
    results: [r("TCS", "Tata Consultancy Services", 2), r("INFY", "Infosys", 3), r("HDFCBANK", "HDFC Bank", 4), r("CDSL", "Central Depository Services (India)", 1), r("TITAN", "Titan Company", 3), r("RELIANCE", "Reliance Industries", 8), r("HAL", "Hindustan Aeronautics", 7)],
    ipos: [
      ipo("SAMPLEFOOD", "Sample Foods", false, addDays(today, -7), addDays(today, -5), [255, 268], today, true, { kind: "Packaged Foods", lot: 55, size: [420, 180], bids: { q: 96.4, n: 71.2, r: 12.8, t: 48.6 }, fin: { y: years, sales: [612.4, 745.9, 903.2], profit: [38.1, 52.7, 81.4], worth: 402.6, debt: 118.3, eps: 9.42 }, doc: true }),
      ipo("SAMPLECAB", "Sample Cables", false, addDays(today, -5), addDays(today, -1), [512, 539], on(2), false, { kind: "Cables - Electricals", lot: 27, size: [0, 1240.5], bids: { q: 6.1, n: 2.4, r: 1.3, t: 2.9 }, fin: { y: years, sales: [1820.3, 1764.8, 1902.1], profit: [-24.6, 11.2, 63.9], worth: 588.2, debt: null, eps: 6.1 }, doc: true }),
      ipo("SAMPLELAB", "Sample Labs", true, addDays(today, -1), on(1), [77, 81], on(4), false, { kind: "Pharmaceuticals", lot: 1600, size: [38.4, 0], bids: { q: 0.4, n: 1.1, r: 0.9, t: 2.4 }, fin: { y: years, sales: [96.2, 118.4, 139.7], profit: [6.1, 9.8, 15.2], worth: 68.4, debt: 41.6, eps: 5.3 }, doc: true }),
      ipo("SAMPLEAERO", "Sample Aerospace", false, on(2), on(4), [100, 106], on(7)),
    ],
  };
}
