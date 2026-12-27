"use client";

import { createClient } from "@/lib/supabase/client";

// The exchange's surveillance measures on an NSE stock (kept by the scanner in surveillance), for the
// badge beside the price. Wording follows NSE's published frameworks (ESM, ASM, GSM).

export type Flags = { esm?: number; lt?: number; st?: number; gsm?: number; ibc?: boolean; t2t?: boolean; bz?: boolean };
export type Surveillance = { flags: Flags; asOf: string };
export type Measure = { short: string; title: string; text: string };

const DELIVERY = "Trade-to-trade: every buy and sell must be delivered, so no intraday trading.";

/** What applies, most serious first. The first one names the badge. */
export function measures(f: Flags): Measure[] {
  const out: Measure[] = [];
  if (f.ibc) out.push({ short: "IBC", title: "Insolvency process", text: "The company has disclosed insolvency proceedings. Very high risk." });
  if (f.gsm != null) {
    const text = [
      "On the exchange's watch list for companies whose price doesn't match their financials.",
      "100% margin and a price band of 5% or lower.",
      `${DELIVERY} Price band 5% or lower; buyers also leave a 50% deposit.`,
      `${DELIVERY} Trades once a week only; buyers also leave a 100% deposit.`,
      `${DELIVERY} Trades once a week only, the price can't rise, and buyers leave a 100% deposit.`,
    ][f.gsm] ?? "Under the exchange's strictest surveillance.";
    out.push({ short: `GSM ${f.gsm}`, title: `Graded surveillance, stage ${f.gsm}`, text });
  }
  if (f.esm != null) {
    const text =
      f.esm === 1
        ? `${DELIVERY} 100% margin, price band 5% (2% if it was already 2%).`
        : `${DELIVERY} 100% margin, price band 2%, and it trades only in periodic call auctions.`;
    out.push({ short: `ESM ${f.esm}`, title: `Enhanced surveillance, stage ${f.esm}`, text: `${text} For companies under ₹1,000 crore whose price has swung sharply.` });
  }
  if (f.lt != null) {
    const text =
      [
        "",
        "100% margin: you need the full value in cash to buy.",
        "100% margin, and the price band is cut to the next lower level.",
        "100% margin, and the price band is cut again.",
        `${DELIVERY} 100% margin and a 5% price band.`,
      ][f.lt] ?? "100% margin.";
    out.push({ short: `ASM LT ${f.lt}`, title: `Additional surveillance (long term), stage ${f.lt}`, text });
  }
  if (f.st != null) {
    const text = f.st === 1 ? "Margin of at least 50% to buy." : "100% margin: you need the full value in cash to buy.";
    out.push({ short: `ASM ST ${f.st}`, title: `Additional surveillance (short term), stage ${f.st}`, text });
  }
  // Said once: ESM, GSM 2 and up and ASM stage 4 already say trade-to-trade.
  const said = out.some((m) => m.text.includes(DELIVERY));
  if (f.bz) out.push({ short: "BZ", title: "Listing rules not met", text: `${said ? "" : `${DELIVERY} `}Moved to the BZ series for not meeting the exchange's listing rules.` });
  else if (f.t2t && !said) out.push({ short: "T2T", title: "Trade-to-trade", text: DELIVERY });
  return out;
}

const cache = new Map<string, Promise<Surveillance | null>>();

export function loadSurveillance(demo: boolean, exchange: string, symbol: string): Promise<Surveillance | null> {
  if (exchange !== "NSE") return Promise.resolve(null);
  // Sample data: one made-up case, so the badge can be seen.
  if (demo) return Promise.resolve(symbol === "WIPRO" ? { flags: { esm: 1, t2t: true }, asOf: "2026-12-24" } : null);
  let p = cache.get(symbol);
  if (!p) {
    p = (async () => {
      const { data, error } = await createClient().from("surveillance").select("flags, as_of").eq("symbol", symbol).maybeSingle();
      if (error || !data) return null;
      return { flags: data.flags as Flags, asOf: data.as_of as string };
    })();
    cache.set(symbol, p);
  }
  return p;
}

/** Every flagged stock at once, for the lists: symbol → badge. Asked again after half an hour. */
let all: { at: number; got: Promise<Map<string, Measure[]>> } | null = null;

export function loadAllSurveillance(demo: boolean): Promise<Map<string, Measure[]>> {
  if (demo) return Promise.resolve(new Map([["WIPRO", measures({ esm: 1, t2t: true })]]));
  if (all && Date.now() - all.at < 30 * 60_000) return all.got;
  const got = (async () => {
    const out = new Map<string, Measure[]>();
    const supabase = createClient();
    // The database returns at most 1,000 rows at a time.
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from("surveillance").select("symbol, flags").order("symbol").range(from, from + 999);
      if (error) throw error;
      for (const r of data ?? []) out.set(r.symbol as string, measures(r.flags as Flags));
      if ((data?.length ?? 0) < 1000) return out;
    }
  })();
  all = { at: Date.now(), got };
  got.catch(() => (all = null)); // tried again by the next list
  return got;
}
