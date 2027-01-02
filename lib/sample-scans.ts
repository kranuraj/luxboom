import { sampleRs } from "@/lib/sample-rs";
import type { Hit } from "@/lib/scans";

const PATTERNS = [
  ["upside", "Upside reversal"],
  ["oops", "Oops reversal"],
  ["reclaim", "10/20/50 reclaim"],
  ["tight3", "3 weeks tight"],
  ["tightlead", "Tight leaders"],
  ["canslim", "CAN SLIM"],
  ["doublebottom", "Double bottom"],
  ["gapfollow", "Gap-up follow-through"],
  ["momentum20", "Monthly momentum"],
];

/** Demo build only: three made-up scans over the sample stocks, one of each pattern, Tight leaders, CAN SLIM, Double bottom, Gap-up follow-through and Monthly momentum. */
export function sampleScans() {
  const { rows, meta } = sampleRs("NSE");
  const today = rows.filter((r) => r.day === rows[0]?.day);
  const plain = ["Sample scan A", "Sample scan B", "Sample scan C"].map((name, i) => ({ id: i + 1, name, note: "", builtin: null as string | null, last_run: meta.updatedAt }));
  const patterns = PATTERNS.map(([builtin, name], i) => ({ id: i + 11, name, note: "", builtin: builtin as string | null, last_run: meta.updatedAt }));
  const hits: (Hit & { screener_id: number })[] = today.flatMap((r, i) =>
    plain.filter((_, k) => i % (k + 2) === 0).map((s) => ({ screener_id: s.id, symbol: r.symbol, exchange: r.exchange, info: { close: r.close ?? undefined, chg: r.dayChange, st: r.emaOrder.join() === "10,20,50,200" } })),
  );
  const rest = today.filter((_, i) => i % 6 === 1 || i % 6 === 5);
  patterns.forEach((s, k) =>
    rest.slice(0, 5).forEach((r, i) => {
      const close = r.close ?? 100;
      const own = s.builtin === "momentum20" ? { turn: (["buy", "hold", "hold", "hold", "sell"] as const)[i], place: i < 4 ? i * 3 + 1 : 57, picked: i && i < 4 ? "2026-09-30" : "2026-11-30", fresh: false, gain: [2.4, 18.6, -3.1, 7.9, -6.2][i] } : s.builtin === "doublebottom" ? { days: i * 4, pivot: Math.round(close * (0.98 - i * 0.02) * 100) / 100, rank: 96 - i * 3, up: i < 3, mom: 91 - i * 9, since: i ? [3.4, -8, 6.1, 1.2][i - 1] : null, state: (["new", "open", "stopped", "open", "below50"] as const)[i] } : s.builtin === "gapfollow" ? { days: i * 3, gap: 11.4 - i * 1.3, wait: 2 + (i % 4), vol: 2.6 - i * 0.3, since: i ? [4.2, -5, 9.3, -1.4][i - 1] : null, state: (["new", "open", "stopped", "open", "below21"] as const)[i] } : s.builtin === "canslim" ? { qg: 96 - i * 13, yg: 58 - i * 6, rank: 97 - i * 3, high52: -0.8 - i * 2.1 } : s.builtin === "tightlead" ? { now: 1.9 - i * 0.2, usual: 3 + (i % 3) * 0.4, width: 63 - i * 6, high52: -0.6 - i * 1.7 } : s.builtin === "tight3" ? { pivot: Math.round(close * (1.052 - i * 0.012) * 100) / 100, to: 5.2 - i * 1.2, tight: 0.6 + i * 0.3, rise: 24 + i * 7 } : { days: i % 3, range: 68 + i * 7, under: s.builtin === "reclaim" ? null : -0.4 - i * 0.5, vol: 1.1 + i * 0.6 + k };
      hits.push({ screener_id: s.id, symbol: r.symbol, exchange: r.exchange, info: { close, chg: r.dayChange, ...own } });
    }),
  );
  return { scans: [...plain, ...patterns], hits };
}
