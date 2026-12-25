import { addDays, todayIST } from "@/lib/dates";
import { DEFAULT_RS_BENCHMARK, type RsMeta, type RsRow } from "@/lib/rs";
import type { Exchange } from "@/lib/types";

// Synthetic RS readings for demo mode: real company names, made-up numbers (the UI labels it "Sample data").

const STOCKS: [string, string, number][] = [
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
  ["SUNPHARMA", "Sun Pharmaceutical Industries", 1802],
  ["TITAN", "Titan Company", 3488],
  ["ULTRACEMCO", "UltraTech Cement", 11240],
  ["BAJFINANCE", "Bajaj Finance", 7310],
  ["HCLTECH", "HCL Technologies", 1784],
  ["WIPRO", "Wipro", 552],
  ["NTPC", "NTPC", 402],
  ["POWERGRID", "Power Grid Corporation of India", 331],
  ["TATASTEEL", "Tata Steel", 156],
  ["ADANIPORTS", "Adani Ports & SEZ", 1418],
  ["COALINDIA", "Coal India", 486],
  ["DIXON", "Dixon Technologies (India)", 14250],
  ["POLYCAB", "Polycab India", 6780],
  ["PERSISTENT", "Persistent Systems", 5420],
  ["TRENT", "Trent", 6915],
  ["HAL", "Hindustan Aeronautics", 4560],
  ["BEL", "Bharat Electronics", 289],
  ["CDSL", "Central Depository Services (India)", 1534],
  ["KAYNES", "Kaynes Technology India", 4870],
  ["APARINDS", "Apar Industries", 8960],
  ["CGPOWER", "CG Power and Industrial Solutions", 712],
  ["ZENTEC", "Zen Technologies", 1688],
  ["SUZLON", "Suzlon Energy", 64],
  ["IRFC", "Indian Railway Finance Corporation", 168],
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
  ["PHOENIXLTD", "The Phoenix Mills", 1712],
  ["JUBLFOOD", "Jubilant FoodWorks", 664],
  ["BSE", "BSE", 2410],
  ["MCX", "Multi Commodity Exchange of India", 6120],
  ["RVNL", "Rail Vikas Nigam", 452],
  ["IRCON", "IRCON International", 238],
  ["BDL", "Bharat Dynamics", 1384],
  ["COCHINSHIP", "Cochin Shipyard", 1820],
  ["DATAPATTNS", "Data Patterns (India)", 2654],
  ["SOLARINDS", "Solar Industries India", 10350],
  ["KEI", "KEI Industries", 4310],
  ["HAVELLS", "Havells India", 1695],
  ["NAUKRI", "Info Edge (India)", 7240],
  ["ETERNAL", "Eternal", 268],
  ["PAYTM", "One 97 Communications", 912],
  ["POLICYBZR", "PB Fintech", 1784],
  ["MAXHEALTH", "Max Healthcare Institute", 1102],
  ["APOLLOHOSP", "Apollo Hospitals Enterprise", 7015],
  ["FORTIS", "Fortis Healthcare", 712],
  ["LAURUSLABS", "Laurus Labs", 648],
  ["GLENMARK", "Glenmark Pharmaceuticals", 1612],
  ["AUROPHARMA", "Aurobindo Pharma", 1238],
  ["TVSMOTOR", "TVS Motor Company", 2645],
  ["EICHERMOT", "Eicher Motors", 5480],
  ["M&M", "Mahindra & Mahindra", 3124],
  ["BAJAJ-AUTO", "Bajaj Auto", 9120],
  ["HINDALCO", "Hindalco Industries", 684],
  ["VEDL", "Vedanta", 472],
  ["NMDC", "NMDC", 72],
  ["ONGC", "Oil & Natural Gas Corporation", 248],
  ["BPCL", "Bharat Petroleum Corporation", 332],
  ["IOC", "Indian Oil Corporation", 148],
  ["GAIL", "GAIL (India)", 196],
  ["TATAPOWER", "Tata Power Company", 418],
  ["ADANIGREEN", "Adani Green Energy", 1012],
  ["WAAREEENER", "Waaree Energies", 3150],
  ["PREMIERENE", "Premier Energies", 1080],
  ["DLF", "DLF", 812],
  ["LODHA", "Lodha Developers", 1295],
  ["PRESTIGE", "Prestige Estates Projects", 1640],
  ["BANKBARODA", "Bank of Baroda", 248],
  ["PNB", "Punjab National Bank", 108],
  ["CANBK", "Canara Bank", 112],
  ["FEDERALBNK", "The Federal Bank", 204],
  ["IDFCFIRSTB", "IDFC First Bank", 72],
  ["CHOLAFIN", "Cholamandalam Investment and Finance", 1520],
  ["MUTHOOTFIN", "Muthoot Finance", 2440],
  ["SHRIRAMFIN", "Shriram Finance", 642],
  ["PIDILITIND", "Pidilite Industries", 3012],
  ["SRF", "SRF", 2890],
  ["NAVINFLUOR", "Navin Fluorine International", 4510],
  ["HINDUNILVR", "Hindustan Unilever", 2480],
  ["NESTLEIND", "Nestle India", 2310],
  ["VBL", "Varun Beverages", 528],
  ["TATACONSUM", "Tata Consumer Products", 1110],
];

/** The same pseudo-random numbers on every load, so the demo (and its tests) stay put. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** The last `n` weekdays up to today, oldest first. */
function sessions(n: number) {
  const out: string[] = [];
  let d = todayIST();
  while (out.length < n) {
    const day = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (day !== 0 && day !== 6) out.unshift(d);
    d = addDays(d, -1);
  }
  return out;
}

const round = (n: number, places = 2) => Math.round(n * 10 ** places) / 10 ** places;
const ORDERS = ["10,20,50,200", "10,20,200,50", "20,10,50,200", "50,20,10,200", "200,50,20,10"];

/** The same stocks as DVRS would read them: its own scores, zones and crosses. */
function asDvrs(rows: RsRow[]): RsRow[] {
  const before = new Map<string, number>();
  const read = new Map<RsRow, RsRow>();
  for (const r of [...rows].sort((a, b) => a.day.localeCompare(b.day))) {
    const ts = Math.max(-100, Math.min(100, round((r.ts ?? 0) * 1.4 - 12 + (r.dayChange ?? 0) * 4, 1)));
    const was = before.get(r.symbol) ?? ts;
    before.set(r.symbol, ts);
    read.set(r, { ...r, ts, ms: round((r.ms ?? 0) * 0.8, 1), bg: ts > 15, bgStarted: ts > 15 && was <= 15, lineUp: ts > 5 && was <= 5, trendUp: ts > 0 && was <= 0, strongBull: ts > 60 && was <= 60 });
  }
  return rows.map((r) => read.get(r)!);
}

export function sampleRs(exchange: Exchange, line?: "dvrs"): { rows: RsRow[]; meta: RsMeta } {
  const rand = seeded(exchange === "NSE" ? 20261028 : 20261029);
  const days = sessions(10);
  const market = days.map(() => round((rand() - 0.45) * 1.6));
  const rows: RsRow[] = [];

  for (const [symbol, name, basePrice] of STOCKS) {
    // A trend that drifts over the sessions: some stocks strengthen, some fade.
    const drift = (rand() - 0.4) * 9;
    let ts = (rand() - 0.5) * 80;
    let prevTs = ts - drift;
    let price = basePrice * (0.9 + rand() * 0.2);
    let high52 = price * (1 + rand() * 0.2);
    let rsHigh = 0.8 + rand() * 0.3;
    let rs = rsHigh * (0.85 + rand() * 0.15);
    const series: RsRow[] = [];
    let prevRsi = 50;

    days.forEach((day, i) => {
      const change = round(market[i] + drift * 0.12 + (rand() - 0.5) * 3);
      price = price * (1 + change / 100);
      prevTs = ts;
      ts = Math.max(-95, Math.min(95, ts + drift + (rand() - 0.5) * 14));
      const ms = Math.max(-90, Math.min(90, ts * 0.9 + (rand() - 0.5) * 30));
      rs = rs * (1 + (change - market[i]) / 100 + (rand() - 0.5) * 0.01);
      const rsNh = rs > rsHigh;
      if (rsNh) rsHigh = rs;
      const priceNh = price > high52;
      if (priceNh) high52 = price;
      const rsi = Math.max(10, Math.min(92, 50 + ms / 2));
      const order = ts > 40 ? ORDERS[0] : ts > 15 ? ORDERS[rand() < 0.6 ? 0 : 1] : ts > -15 ? ORDERS[1 + Math.floor(rand() * 2)] : ORDERS[3 + Math.floor(rand() * 2)];
      series.push({
        exchange,
        symbol,
        name,
        day,
        ts: round(ts, 1),
        ms: round(ms, 1),
        rsNh,
        rsBefore: rsNh && !priceNh,
        bg: ts > 20,
        bgStarted: ts > 20 && prevTs <= 20,
        trendUp: ts > 0 && prevTs <= 0,
        strongBull: ts > 60 && prevTs <= 60,
        close: round(price),
        dayChange: change,
        marketChange: market[i],
        fromHigh52: round(((price - high52) / high52) * 100),
        rvol: round(0.6 + Math.max(0, ts) / 40 + rand() * 1.4),
        rsi: round(rsi, 1),
        rsi70: rsi > 70 && prevRsi <= 70,
        adrPct: round(1.6 + ((Math.abs(ms) * 7) % 70) / 10, 2),
        tt: ts > 40,
        rsRating: Math.max(1, Math.min(99, Math.round(50 + ts / 2))),
        rsRatings: [ms, (ts + ms) / 2, ts, ts * 0.8, ts].map((v) => Math.max(1, Math.min(99, Math.round(50 + v / 2)))),
        rsDays: Math.max(10, Math.min(90, Math.round(50 + ts / 3))),
        emaOrder: order.split(",").map(Number),
        ltp: null,
      });
      prevRsi = rsi;
    });
    const ltp = series[series.length - 1].close;
    for (const r of series) rows.push({ ...r, ltp });
  }

  if (line === "dvrs") rows.splice(0, rows.length, ...asDvrs(rows));
  // Newest session first, strongest Trend Score first within a session, as the database returns them.
  rows.sort((a, b) => (a.day === b.day ? (b.ts ?? -999) - (a.ts ?? -999) : a.day < b.day ? 1 : -1));
  return {
    rows,
    meta: {
      updatedAt: new Date().toISOString(),
      status: "provisional",
      benchmark: DEFAULT_RS_BENCHMARK.symbol,
      benchmarkName: DEFAULT_RS_BENCHMARK.name,
      asOf: days[days.length - 1],
    },
  };
}
