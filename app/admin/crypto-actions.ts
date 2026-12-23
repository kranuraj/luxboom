"use server";

import { isDemo } from "@/lib/config";
import { type Days, PAPER, PAPER_COINS, PAPER_START, paperRun, type PaperRun } from "@/lib/crypto-paper";
import { createClient } from "@/lib/supabase/server";

const DAY = 86_400_000;

/** The crypto paper trades so far (Admin → Lab). Admins only. Only reads Binance's public daily prices. */
export async function cryptoPaper(): Promise<{ ok: true; runs: { name: string; run: PaperRun | null }[] } | { ok: false; message: string }> {
  if (isDemo) return { ok: false, message: "Sample data only." };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const { data: me } = data.user ? await supabase.from("profiles").select("is_admin").eq("id", data.user.id).maybeSingle() : { data: null };
  if (!me?.is_admin) return { ok: false, message: "Admins only." };
  const now = Date.now();
  // From before the start (for the average), 1,000 days per request.
  const since = PAPER_START - (PAPER.days + 10) * DAY;
  try {
    const runs = await Promise.all(
      PAPER_COINS.map(async ({ pair, name }) => {
        const days: Days = { time: [], open: [], close: [] };
        for (let from = since; from <= now; from += 1000 * DAY) {
          const res = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${pair}&interval=1d&startTime=${from}&endTime=${from + 1000 * DAY - 1}&limit=1000`, { next: { revalidate: 60 } });
          if (!res.ok) throw new Error(`Binance ${res.status}`);
          for (const r of (await res.json()) as [number, string, string, string, string][]) {
            days.time.push(r[0]);
            days.open.push(Number(r[1]));
            days.close.push(Number(r[4]));
          }
        }
        return { name, run: paperRun(days, PAPER_START, now) };
      }),
    );
    return { ok: true, runs };
  } catch (e) {
    console.error("cryptoPaper:", (e as Error).message);
    return { ok: false, message: "Couldn't read Binance's prices. Try again in a minute." };
  }
}
