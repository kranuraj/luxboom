import { addDays, todayIST } from "@/lib/dates";
import type { Exchange, FeedMeta, Person, SignalRow } from "@/lib/types";

// Synthetic demo data, shown only when Supabase is not configured.
// Real company names with made-up signals: the UI labels it "Sample data".

const NSE: [string, string, number][] = [
  ["RELIANCE", "Reliance Industries", 2945],
  ["TCS", "Tata Consultancy Services", 4120],
  ["HDFCBANK", "HDFC Bank", 1688],
  ["INFY", "Infosys", 1872],
  ["ICICIBANK", "ICICI Bank", 1294],
  ["BHARTIARTL", "Bharti Airtel", 1715],
  ["ITC", "ITC", 468],
  ["LT", "Larsen & Toubro", 3640],
  ["SBIN", "State Bank of India", 812],
  ["AXISBANK", "Axis Bank", 1162],
  ["MARUTI", "Maruti Suzuki India", 12480],
  ["SUNPHARMA", "Sun Pharmaceutical", 1802],
  ["TITAN", "Titan Company", 3488],
  ["ULTRACEMCO", "UltraTech Cement", 11240],
  ["ASIANPAINT", "Asian Paints", 2896],
  ["BAJFINANCE", "Bajaj Finance", 7310],
  ["HCLTECH", "HCL Technologies", 1784],
  ["WIPRO", "Wipro", 552],
  ["NTPC", "NTPC", 402],
  ["POWERGRID", "Power Grid Corporation", 331],
  ["TATAMOTORS", "Tata Motors", 1012],
  ["TATASTEEL", "Tata Steel", 156],
  ["ADANIPORTS", "Adani Ports & SEZ", 1418],
  ["COALINDIA", "Coal India", 486],
  ["DIXON", "Dixon Technologies", 14250],
  ["POLYCAB", "Polycab India", 6780],
  ["PERSISTENT", "Persistent Systems", 5420],
  ["TRENT", "Trent", 6915],
  ["HAL", "Hindustan Aeronautics", 4560],
  ["BEL", "Bharat Electronics", 289],
  ["CDSL", "Central Depository Services", 1534],
  ["KAYNES", "Kaynes Technology", 4870],
  ["APARINDS", "Apar Industries", 8960],
  ["CGPOWER", "CG Power & Industrial", 712],
  ["ZENTEC", "Zen Technologies", 1688],
  ["SUZLON", "Suzlon Energy", 64],
  ["IRFC", "Indian Railway Finance Corp", 168],
  ["MAZDOCK", "Mazagon Dock Shipbuilders", 4420],
  ["ANGELONE", "Angel One", 2730],
  ["KPITTECH", "KPIT Technologies", 1655],
  ["COFORGE", "Coforge", 8290],
  ["LUPIN", "Lupin", 2088],
  ["DIVISLAB", "Divi's Laboratories", 5870],
  ["VOLTAS", "Voltas", 1734],
  ["CUMMINSIND", "Cummins India", 3745],
  ["ABB", "ABB India", 7350],
  ["SIEMENS", "Siemens", 6920],
  ["GODREJPROP", "Godrej Properties", 2814],
  ["PHOENIXLTD", "Phoenix Mills", 1712],
  ["JUBLFOOD", "Jubilant FoodWorks", 664],
];

const BSE_ONLY: [string, string, number][] = [
  ["SHILCHAR", "Shilchar Technologies", 6420],
  ["PRAVEG", "Praveg", 812],
  ["ACE", "Action Construction Equipment", 1384],
  ["KRISHIVAL", "Krishival Foods", 412],
  ["SAKSOFT", "Saksoft", 268],
  ["NIBE", "NIBE", 1620],
  ["WAAREERTL", "Waaree Renewable Technologies", 1488],
  ["SHAILY", "Shaily Engineering Plastics", 1724],
];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function seedFrom(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const ORDERS = [
  [10, 20, 50, 200],
  [10, 20, 50, 200],
  [10, 20, 50, 200],
  [20, 10, 50, 200],
  [20, 50, 10, 200],
  [10, 50, 20, 200],
  [50, 20, 10, 200],
  [200, 50, 20, 10],
  [10, 20, 200, 50],
  [20, 10, 200, 50],
];

function isTradingDay(ymd: string) {
  const day = new Date(`${ymd}T00:00:00Z`).getUTCDay();
  return day !== 0 && day !== 6;
}

// Two sample stocks pretend to be recent listings so the IPO filter has something to show.
const SAMPLE_LISTED: Record<string, number> = { ZENTEC: 75, NIBE: 140 };

export function sampleRows(exchange: Exchange, lookbackDays: number): SignalRow[] {
  const today = todayIST();
  const listedOn = (symbol: string) => (symbol in SAMPLE_LISTED ? addDays(today, -SAMPLE_LISTED[symbol]) : null);
  const universe = exchange === "NSE" ? NSE : [...NSE, ...BSE_ONLY];
  const rand = rng(seedFrom(`${exchange}-${today}`));
  const rows: SignalRow[] = [];

  for (let back = 0; back <= lookbackDays; back++) {
    const date = addDays(today, -back);
    if (!isTradingDay(date)) continue;
    const dots = back === 0 ? 14 : 3 + Math.floor(rand() * 7);
    for (let i = 0; i < dots; i++) {
      const [symbol, name, base] = universe[Math.floor(rand() * universe.length)];
      const shade = rand() < 0.45 ? "dark" : "light";
      const emaOrder = ORDERS[Math.floor(rand() * ORDERS.length)];
      const close = Math.round(base * (0.9 + rand() * 0.2) * 10) / 10;
      const adrPct = Math.round((1.5 + rand() * 5) * 100) / 100;
      const rsi = Math.round((38 + rand() * 40) * 100) / 100;
      rows.push({
        id: `${exchange}-${symbol}-dot-${date}`,
        exchange,
        symbol,
        name,
        type: "dot",
        date,
        dotDate: null,
        shade,
        emaOrder,
        close,
        rvol: Math.round((0.6 + rand() * 2.2) * 10) / 10,
        listedOn: listedOn(symbol),
        dotClose: close,
        adrPct,
        rsi,
        rsi70: rsi > 70 && rsi < 74,
        channelDev: Math.round((rand() * 4 - 2.4) * 1000) / 1000,
        fromHigh52: -Math.round(rand() * 3500) / 100,
      });

      // Some green dots break out a few sessions later.
      const gap = 1 + Math.floor(rand() * 6);
      const breakoutDate = addDays(date, gap);
      if (rand() < 0.42 && breakoutDate <= today && isTradingDay(breakoutDate)) {
        rows.push({
          id: `${exchange}-${symbol}-breakout-${breakoutDate}`,
          exchange,
          symbol,
          name,
          type: "breakout",
          date: breakoutDate,
          dotDate: date,
          shade,
          emaOrder: rand() < 0.6 ? [10, 20, 50, 200] : emaOrder,
          close: Math.round(close * (1.02 + rand() * 0.05) * 10) / 10,
          rvol: Math.round((1.2 + rand() * 2.4) * 10) / 10,
          listedOn: listedOn(symbol),
          dotClose: close,
          adrPct,
          rsi: Math.min(85, rsi + 6),
          rsi70: rsi + 6 > 70 && rsi + 6 < 74,
          channelDev: Math.round((rand() * 4 - 2.2) * 1000) / 1000,
          fromHigh52: -Math.round(rand() * 2500) / 100,
        });
      }
    }
  }

  // One signal per stock per day and type.
  const seen = new Set<string>();
  return rows
    .filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.symbol.localeCompare(b.symbol)));
}

export function sampleMeta(): FeedMeta {
  const now = new Date();
  return { updatedAt: now.toISOString(), status: "provisional" };
}

export const samplePeople = (): Person[] => [
  { id: "1", email: "rahul.traders@gmail.com", username: null, expires_at: null, full_name: "Rahul S", tradingview_username: "rahul_trades", status: "pending", is_admin: false, created_at: new Date(Date.now() - 2 * 3600e3).toISOString() },
  { id: "2", email: "priya.k@outlook.com", username: null, expires_at: null, full_name: "Priya K", tradingview_username: "priyak", status: "pending", is_admin: false, created_at: new Date(Date.now() - 26 * 3600e3).toISOString() },
  { id: "3", email: "admin@example.com", username: null, expires_at: null, full_name: "LuxBoom", tradingview_username: "luxboom", status: "approved", is_admin: true, created_at: new Date(Date.now() - 40 * 86400e3).toISOString() },
  { id: "4", email: "vikramswing@members.luxboom.app", username: "vikramswing", expires_at: null, full_name: null, tradingview_username: "vikramswing", status: "approved", is_admin: false, created_at: new Date(Date.now() - 12 * 86400e3).toISOString() },
  { id: "5", email: "deepa_m@members.luxboom.app", username: "deepa_m", expires_at: "2026-10-01", full_name: null, tradingview_username: "deepa_m", status: "removed", is_admin: false, created_at: new Date(Date.now() - 30 * 86400e3).toISOString() },
];
