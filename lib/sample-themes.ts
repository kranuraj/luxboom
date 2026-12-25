import { addDays, todayIST } from "@/lib/dates";
import { FIT_MIN, type MarketHealth, type PeriodValues, type SignalDay, type TrailPoint, type Theme, type ThemeFeed, type ThemeState, type ThemeStock } from "@/lib/themes";

// Demo-mode theme readings: made-up but plausible, and the same on every load (seeded random),
// so the screenshots and tests stay stable. Only the dates follow today.

const BASKETS: [string, [string, string][]][] = [
  ["Defence", [["HAL", "Hindustan Aeronautics"], ["BEL", "Bharat Electronics"], ["BDL", "Bharat Dynamics"], ["MAZDOCK", "Mazagon Dock Shipbuilders"], ["COCHINSHIP", "Cochin Shipyard"], ["GRSE", "Garden Reach Shipbuilders"], ["DATAPATTNS", "Data Patterns (India)"], ["ASTRAMICRO", "Astra Microwave Products"], ["SOLARINDS", "Solar Industries India"], ["MTARTECH", "MTAR Technologies"]]],
  ["Railways", [["IRFC", "Indian Railway Finance Corp"], ["RVNL", "Rail Vikas Nigam"], ["IRCON", "Ircon International"], ["RAILTEL", "RailTel Corp of India"], ["IRCTC", "Indian Railway Catering"], ["TITAGARH", "Titagarh Rail Systems"], ["JWL", "Jupiter Wagons"], ["TEXRAIL", "Texmaco Rail & Engineering"], ["RITES", "RITES"]]],
  ["PSU Banks", [["SBIN", "State Bank of India"], ["BANKBARODA", "Bank of Baroda"], ["PNB", "Punjab National Bank"], ["CANBK", "Canara Bank"], ["UNIONBANK", "Union Bank of India"], ["INDIANB", "Indian Bank"], ["BANKINDIA", "Bank of India"], ["MAHABANK", "Bank of Maharashtra"]]],
  ["Private Banks", [["HDFCBANK", "HDFC Bank"], ["ICICIBANK", "ICICI Bank"], ["KOTAKBANK", "Kotak Mahindra Bank"], ["AXISBANK", "Axis Bank"], ["INDUSINDBK", "IndusInd Bank"], ["FEDERALBNK", "Federal Bank"], ["IDFCFIRSTB", "IDFC First Bank"], ["AUBANK", "AU Small Finance Bank"]]],
  ["Capital Markets", [["BSE", "BSE"], ["MCX", "Multi Commodity Exchange"], ["CDSL", "Central Depository Services"], ["ANGELONE", "Angel One"], ["CAMS", "Computer Age Management"], ["KFINTECH", "KFin Technologies"], ["MOTILALOFS", "Motilal Oswal Financial"], ["HDFCAMC", "HDFC Asset Management"]]],
  ["IT Services", [["TCS", "Tata Consultancy Services"], ["INFY", "Infosys"], ["HCLTECH", "HCL Technologies"], ["WIPRO", "Wipro"], ["TECHM", "Tech Mahindra"], ["LTIM", "LTIMindtree"], ["PERSISTENT", "Persistent Systems"], ["COFORGE", "Coforge"], ["MPHASIS", "Mphasis"], ["KPITTECH", "KPIT Technologies"]]],
  ["Pharma", [["SUNPHARMA", "Sun Pharmaceutical"], ["DRREDDY", "Dr. Reddy's Laboratories"], ["CIPLA", "Cipla"], ["DIVISLAB", "Divi's Laboratories"], ["LUPIN", "Lupin"], ["AUROPHARMA", "Aurobindo Pharma"], ["ZYDUSLIFE", "Zydus Lifesciences"], ["TORNTPHARM", "Torrent Pharmaceuticals"], ["GLENMARK", "Glenmark Pharmaceuticals"]]],
  ["Hospitals & Diagnostics", [["APOLLOHOSP", "Apollo Hospitals"], ["MAXHEALTH", "Max Healthcare Institute"], ["FORTIS", "Fortis Healthcare"], ["NH", "Narayana Hrudayalaya"], ["MEDANTA", "Global Health"], ["RAINBOW", "Rainbow Children's Medicare"], ["LALPATHLAB", "Dr. Lal PathLabs"]]],
  ["Auto", [["MARUTI", "Maruti Suzuki India"], ["M&M", "Mahindra & Mahindra"], ["BAJAJ-AUTO", "Bajaj Auto"], ["EICHERMOT", "Eicher Motors"], ["HEROMOTOCO", "Hero MotoCorp"], ["TVSMOTOR", "TVS Motor Company"], ["ASHOKLEY", "Ashok Leyland"]]],
  ["EV & Batteries", [["EXIDEIND", "Exide Industries"], ["ARE&M", "Amara Raja Energy & Mobility"], ["SONACOMS", "Sona BLW Precision Forgings"], ["UNOMINDA", "Uno Minda"], ["OLECTRA", "Olectra Greentech"], ["JBMA", "JBM Auto"], ["GREAVESCOT", "Greaves Cotton"]]],
  ["Power & Utilities", [["NTPC", "NTPC"], ["POWERGRID", "Power Grid Corp of India"], ["TATAPOWER", "Tata Power"], ["ADANIPOWER", "Adani Power"], ["JSWENERGY", "JSW Energy"], ["NHPC", "NHPC"], ["TORNTPOWER", "Torrent Power"], ["IEX", "Indian Energy Exchange"]]],
  ["Renewable Energy", [["ADANIGREEN", "Adani Green Energy"], ["WAAREEENER", "Waaree Energies"], ["PREMIERENE", "Premier Energies"], ["SUZLON", "Suzlon Energy"], ["INOXWIND", "Inox Wind"], ["KPIGREEN", "KPI Green Energy"], ["NTPCGREEN", "NTPC Green Energy"]]],
  ["Capital Goods", [["LT", "Larsen & Toubro"], ["SIEMENS", "Siemens"], ["ABB", "ABB India"], ["CGPOWER", "CG Power and Industrial"], ["BHEL", "Bharat Heavy Electricals"], ["THERMAX", "Thermax"], ["CUMMINSIND", "Cummins India"], ["KEC", "KEC International"]]],
  ["Cables & Electricals", [["POLYCAB", "Polycab India"], ["KEI", "KEI Industries"], ["HAVELLS", "Havells India"], ["FINCABLES", "Finolex Cables"], ["RRKABEL", "R R Kabel"], ["CROMPTON", "Crompton Greaves Consumer"]]],
  ["Electronics (EMS)", [["DIXON", "Dixon Technologies"], ["KAYNES", "Kaynes Technology"], ["SYRMA", "Syrma SGS Technology"], ["AMBER", "Amber Enterprises"], ["AVALON", "Avalon Technologies"], ["PGEL", "PG Electroplast"]]],
  ["Metals & Mining", [["TATASTEEL", "Tata Steel"], ["JSWSTEEL", "JSW Steel"], ["HINDALCO", "Hindalco Industries"], ["VEDL", "Vedanta"], ["SAIL", "Steel Authority of India"], ["NMDC", "NMDC"], ["NATIONALUM", "National Aluminium"], ["HINDCOPPER", "Hindustan Copper"]]],
  ["Oil & Gas", [["RELIANCE", "Reliance Industries"], ["ONGC", "Oil & Natural Gas Corp"], ["OIL", "Oil India"], ["BPCL", "Bharat Petroleum"], ["IOC", "Indian Oil Corp"], ["GAIL", "GAIL (India)"], ["PETRONET", "Petronet LNG"], ["IGL", "Indraprastha Gas"]]],
  ["FMCG", [["HINDUNILVR", "Hindustan Unilever"], ["ITC", "ITC"], ["NESTLEIND", "Nestle India"], ["BRITANNIA", "Britannia Industries"], ["DABUR", "Dabur India"], ["MARICO", "Marico"], ["GODREJCP", "Godrej Consumer Products"], ["TATACONSUM", "Tata Consumer Products"]]],
  ["Realty", [["DLF", "DLF"], ["GODREJPROP", "Godrej Properties"], ["OBEROIRLTY", "Oberoi Realty"], ["PRESTIGE", "Prestige Estates Projects"], ["LODHA", "Lodha Developers"], ["PHOENIXLTD", "Phoenix Mills"], ["BRIGADE", "Brigade Enterprises"]]],
  ["Chemicals", [["PIDILITIND", "Pidilite Industries"], ["SRF", "SRF"], ["DEEPAKNTR", "Deepak Nitrite"], ["AARTIIND", "Aarti Industries"], ["NAVINFLUOR", "Navin Fluorine International"], ["PIIND", "PI Industries"], ["TATACHEM", "Tata Chemicals"]]],
];

/** mulberry32: a tiny seeded random generator. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ (t + t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (n: number, places = 2) => Math.round(n * 10 ** places) / 10 ** places;
const pct = (count: number, of: number) => (of ? Math.round((count / of) * 100) : 0);

/** The last weekday on or before a date. */
function lastWeekday(ymd: string) {
  let d = ymd;
  while ([0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) d = addDays(d, -1);
  return d;
}

/** Ahead of / behind Nifty over 1 month, and strength rising / falling over the last week. */
/** The last `n` weekdays up to `ymd`, oldest first. */
function sessions(ymd: string, n: number) {
  const out: string[] = [];
  let d = ymd;
  while (out.length < n) {
    out.unshift(d);
    d = lastWeekday(addDays(d, -1));
  }
  return out;
}

/** Signals per session (a signal on a weekend counts on the Friday before), and whether they cluster. */
function timelineOf(stocks: ThemeStock[], days: string[], extra: () => number) {
  const timeline: SignalDay[] = days.map((d) => ({ d, dots: 0, breakouts: 0 }));
  const at = (date: string) => {
    const session = lastWeekday(date);
    return timeline.find((t) => t.d === session);
  };
  for (const s of stocks) {
    if (s.dot) at(s.dot)!.dots += 1;
    if (s.breakout) at(s.breakout)!.breakouts += 1;
  }
  // Older signals, so the timeline has some history before the latest week.
  for (const t of timeline.slice(0, -5)) {
    t.dots += extra();
    t.breakouts += extra() > 0 && extra() > 0 ? 1 : 0;
  }
  const window = timeline.slice(-5);
  const dots = window.reduce((n, t) => n + t.dots, 0);
  const breakouts = window.reduce((n, t) => n + t.breakouts, 0);
  const on = dots >= 3 || breakouts >= 2;
  let since: string | null = null;
  if (on) {
    let d = 0;
    let b = 0;
    for (const t of window) {
      d += t.dots;
      b += t.breakouts;
      if (d >= 3 || b >= 2) {
        since = t.d;
        break;
      }
    }
  }
  return { timeline, ignition: { on, since, dots, breakouts } };
}

/**
 * Twenty daily points ending at the theme's current position, turning clockwise as themes usually do:
 * five weekly anchors, filled in day by day.
 */
function trailOf(x: number, y: number, score: number, days: string[], wobble: () => number): TrailPoint[] {
  // Scale the axes alike so the turn looks natural, then step back in time anticlockwise.
  const sx = 4;
  const sy = 12;
  const angle = Math.atan2(y / sy, x / sx);
  const radius = Math.max(0.6, Math.hypot(x / sx, y / sy));
  const anchors = [4, 3, 2, 1, 0].map((k) => {
    const a = angle + k * (0.32 + wobble() * 0.1);
    const r = radius * (1 + k * 0.08 + wobble() * 0.08);
    return k === 0 ? { x, y } : { x: Math.cos(a) * r * sx, y: Math.sin(a) * r * sy };
  });
  const points: TrailPoint[] = [];
  const n = days.length;
  for (let i = 0; i < n; i++) {
    const pos = (i / (n - 1)) * 4;
    const k = Math.min(3, Math.floor(pos));
    const f = pos - k;
    const px = anchors[k].x + (anchors[k + 1].x - anchors[k].x) * f + (i < n - 1 ? wobble() * 0.4 : 0);
    const py = Math.round(anchors[k].y + (anchors[k + 1].y - anchors[k].y) * f + (i < n - 1 ? wobble() * 3 : 0));
    const pxr = i === n - 1 ? x : round(px);
    const pyr = i === n - 1 ? y : py;
    points.push({
      d: days[i],
      x: pxr,
      y: pyr,
      v: Math.max(2, Math.min(98, Math.round(score - (n - 1 - i) * (y / 5) * 0.2))),
      s: stateOf(pxr, pyr),
    });
  }
  return points;
}

function stateOf(rsMonth: number, change: number): ThemeState {
  if (rsMonth > 0) return change >= 0 ? "leading" : "fading";
  return change > 0 ? "emerging" : "lagging";
}

/** Ranks by score, 1 = highest. */
function ranks(scores: number[]) {
  const order = scores.map((s, i) => [s, i] as const).sort((a, b) => b[0] - a[0]);
  const out = new Array<number>(scores.length);
  order.forEach(([, i], r) => (out[i] = r + 1));
  return out;
}

export function sampleThemes(): ThemeFeed {
  const rand = seeded(20261022);
  const asOf = lastWeekday(todayIST());
  const nifty: PeriodValues = { d: 0.42, t: 0.7, w: 1.1, m: 2.3, q: 4.8 };
  const spread = (scale: number) => (rand() - 0.5) * 2 * scale;
  const days = sessions(asOf, 20);

  const drafts = BASKETS.map(([name, list], i) => {
    // Each theme gets a trend now and a trend a month ago, so some are turning up and some down.
    const trend = spread(1);
    const before = spread(1);
    const ret: PeriodValues = {
      d: round(trend * 1.6 + spread(0.6)),
      t: round(trend * 2.8 + spread(1)),
      w: round(trend * 4 + spread(1.5)),
      m: round(trend * 7 + before * 3 + spread(2)),
      q: round(before * 12 + trend * 5 + spread(3)),
    };
    const stocks: ThemeStock[] = list.map(([symbol, stockName]) => {
      const tilt = trend * 0.7 + spread(0.9);
      const r: PeriodValues = {
        d: round((ret.d ?? 0) + spread(1.2)),
        t: round((ret.t ?? 0) + spread(2)),
        w: round((ret.w ?? 0) + spread(3)),
        m: round((ret.m ?? 0) + spread(5)),
        q: round((ret.q ?? 0) + spread(8)),
      };
      const above50 = tilt > -0.15;
      const stacked = tilt > 0.35;
      const recent = (span: number) => addDays(asOf, -Math.floor(rand() * span));
      const rsi = round(50 + tilt * 18 + spread(6), 1);
      const adr = round(2.2 + Math.max(0, tilt) * 3 + rand() * 1.8);
      const rvol = round(0.7 + Math.max(0, tilt) * 1.8 + rand() * 0.9);
      const checks = { ema: stacked, rsi: rsi >= 55, adr: adr > 4, vol: rvol >= 2 };
      return {
        symbol,
        name: stockName,
        close: round(80 + rand() * 4000),
        ret: r,
        above20: tilt > -0.3,
        above50,
        emaOrder: stacked ? "10,20,50,200" : tilt < -0.55 ? "200,50,20,10" : above50 ? "10,20,200,50" : "20,10,50,200",
        rsi,
        dot: rand() < 0.06 + Math.max(0, trend) * 0.16 ? recent(9) : null,
        breakout: rand() < 0.03 + Math.max(0, trend) * 0.12 ? recent(6) : null,
        newHigh: tilt > 0.6 && rand() < 0.6,
        volRatio: round(0.8 + Math.max(0, tilt) * 1.2 + rand() * 0.4),
        adr,
        rvol,
        checks,
        fit: Object.values(checks).filter(Boolean).length,
        rsHigh: rand() < 0.15 + trend * 0.15,
        rsNear: rand() < 0.4 + trend * 0.2,
        tight: rand() < 0.35,
      };
    });
    const n = stocks.length;
    const signals = timelineOf(stocks, days, () => (rand() < 0.08 + Math.max(0, before) * 0.12 ? 1 : 0));
    const rs: PeriodValues = Object.fromEntries(
      (["d", "t", "w", "m", "q"] as const).map((p) => [p, round((ret[p] ?? 0) - (nifty[p] ?? 0))]),
    );
    const score = Math.max(4, Math.min(97, Math.round(50 + trend * 38 + spread(6))));
    const scoreW = Math.max(3, Math.min(96, Math.round(score + spread(16) - before * 8)));
    const scoreM = Math.max(3, Math.min(96, Math.round(50 + before * 36)));
    return {
      id: i + 1,
      name,
      count: n,
      size: n,
      missing: i === 2 ? ["CENTRALBK"] : [],
      ret,
      rs,
      breadth20: pct(stocks.filter((s) => s.above20).length, n),
      breadth50: pct(stocks.filter((s) => s.above50).length, n),
      stacked: pct(stocks.filter((s) => s.emaOrder === "10,20,50,200").length, n),
      newHighs: pct(stocks.filter((s) => s.newHigh).length, n),
      volRatio: round(stocks.map((s) => s.volRatio ?? 1).sort((a, b) => a - b)[Math.floor(n / 2)]),
      dots: stocks.filter((s) => s.dot).length,
      breakouts: stocks.filter((s) => s.breakout).length,
      score,
      scoreW,
      scoreM,
      fit: stocks.filter((s) => (s.fit ?? 0) >= FIT_MIN).length,
      timeline: signals.timeline,
      ignition: signals.ignition,
      stocks,
    };
  });

  const now = ranks(drafts.map((t) => t.score));
  const week = ranks(drafts.map((t) => t.scoreW));
  const month = ranks(drafts.map((t) => t.scoreM));
  const themes: Theme[] = drafts.map((t, i) => ({
    ...t,
    rank: now[i],
    rankW: week[i],
    rankM: month[i],
    state: stateOf(t.rs.m ?? 0, t.score - t.scoreW),
    trail: trailOf(t.rs.m ?? 0, t.score - t.scoreW, t.score, days, () => rand() - 0.5),
  }));
  const n = themes.length;
  for (const t of themes) {
    const st = t.trail?.map((p) => p.s).filter(Boolean) ?? [];
    let days = 0;
    for (let k = st.length - 1; k >= 0 && (st[k] === t.state || (days === 0 && k === st.length - 1)); k--) days++;
    t.stateDays = Math.max(1, days);
    const start = Math.max(1, Math.min(n, (t.rankM ?? t.rank) + Math.round((rand() - 0.5) * 4)));
    t.rankHistory = Array.from({ length: 12 }, (_, k) =>
      k === 11 ? t.rank : Math.max(1, Math.min(n, Math.round(start + ((t.rank - start) * k) / 11 + (rand() - 0.5) * 3))),
    );
    t.badges = {
      leader: t.rank <= 5 && (t.rankW ?? 99) <= 5 && (t.rankM ?? 99) <= 5,
      thrust: t.breadth20 >= 60 && t.state === "emerging",
      highsUp: t.newHighs >= 20,
      jumper: (t.rankM ?? 0) > n / 2 && (t.rankM ?? 0) - t.rank >= 8,
      accum: t.state === "lagging" && t.breadth20 >= 50,
    };
  }

  // One stock in two themes, as many real ones are (the made-up readings above stay the same).
  const second = themes.find((t) => t.name === "Renewable Energy");
  const shared = themes.find((t) => t.name === "Power & Utilities")?.stocks.find((s) => s.symbol === "TATAPOWER");
  if (second && shared) {
    second.stocks.push(shared);
    second.count += 1;
    second.size += 1;
  }

  return {
    exchange: "NSE",
    updatedAt: new Date().toISOString(),
    asOf,
    status: "provisional",
    nifty: { ret: nifty },
    market: {
      niftyAbove50: true,
      niftyAbove200: true,
      above50: 58,
      above200: 64,
      stocks: 1840,
      health: sampleHealth(asOf),
      mood: {
        score: 64,
        zone: "Greed",
        factors: {
          momentum: { score: 60, detail: "Nifty 30-day EMA +0.6% vs 90-day" },
          breadth: { score: 58, detail: "1,402 up, 1,098 down" },
          strength: { score: 70, detail: "96 at 52-week highs, 41 at lows" },
          volatility: { score: 36, detail: "India VIX 15.7 (+11% vs 50-day avg)" },
          gold: { score: 96, detail: "Gold −1.2% vs Nifty +3.4% over 20 days" },
        },
      },
    },
    themes: themes.sort((a, b) => a.rank - b.rank),
  };
}

/** Sample market health: a market that dipped and is recovering, with falling stages still ahead of rising ones. */
function sampleHealth(asOf: string): MarketHealth {
  const days: string[] = [];
  const at = new Date(`${asOf}T00:00:00Z`);
  while (days.length < 60) {
    if (at.getUTCDay() % 6 !== 0) days.unshift(at.toISOString().slice(0, 10));
    at.setUTCDate(at.getUTCDate() - 1);
  }
  const wave = days.map((_, i) => Math.sin(i / 9 + 1.4) * 0.7 + Math.sin(i * 2.3) * 0.35);
  const count = (base: number, spread: number, sign: number) => wave.map((w, i) => Math.max(2, Math.round(base + sign * w * spread + Math.cos(i * 1.7) * base * 0.1)));
  const weeks = days.filter((_, i) => i % 5 === 4).slice(-13);
  return {
    days,
    hi: count(46, 40, 1),
    lo: count(38, 32, -1),
    up: count(1240, 620, 1),
    dn: count(1180, 600, -1),
    up4: count(110, 80, 1),
    dn4: count(88, 70, -1),
    a50: wave.map((_, i) => Math.round(52 + 16 * Math.sin(i / 9 + 0.9))),
    weeks,
    stages: weeks.map((_, i) => [430 + i * 6, 560 + Math.round(90 * Math.sin(i / 3)), 390 - i * 5, 640 - i * 3]),
    checks: { highs: true, moves: true, big: true, above50: true, stages: false },
    good: 4,
    verdict: "Healthy",
  };
}
