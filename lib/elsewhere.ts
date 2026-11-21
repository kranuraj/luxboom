// The Themes stock card's "Elsewhere in LuxBoom": the stock on the RT and RS tabs (NSE, daily).
import { sampleRetests } from "@/lib/retest";
import { sampleRs } from "@/lib/sample-rs";
import { createClient } from "@/lib/supabase/client";

export type Elsewhere = {
  rt: { status: "retesting" | "bounced"; ema: number; touchDate: string | null } | null;
  rs: { day: string; ts: number | null; rsNh: boolean; bg: boolean } | null;
};

export async function fetchElsewhere(symbol: string, demo: boolean): Promise<Elsewhere> {
  if (demo) {
    const r = sampleRetests("D").find((x) => x.symbol === symbol);
    const s = sampleRs("NSE").rows.find((x) => x.symbol === symbol);
    return {
      rt: r ? { status: r.status, ema: r.ema, touchDate: r.touchDate } : null,
      rs: s ? { day: s.day, ts: s.ts, rsNh: s.rsNh, bg: s.bg } : null,
    };
  }
  const db = createClient();
  const [rt, rs] = await Promise.all([
    db.from("retests").select("status, ema, touch_date").eq("exchange", "NSE").eq("symbol", symbol).order("touch_date", { ascending: false }).limit(1).maybeSingle(),
    db.from("rs_daily").select("day, ts, rs_nh, bg").eq("exchange", "NSE").eq("symbol", symbol).order("day", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const r = rt.data as { status: string; ema: number; touch_date: string | null } | null;
  const s = rs.data as { day: string; ts: number | string | null; rs_nh: boolean; bg: boolean } | null;
  return {
    rt: r ? { status: r.status === "bounced" ? "bounced" : "retesting", ema: Number(r.ema), touchDate: r.touch_date } : null,
    rs: s ? { day: s.day, ts: s.ts == null ? null : Number(s.ts), rsNh: Boolean(s.rs_nh), bg: Boolean(s.bg) } : null,
  };
}
