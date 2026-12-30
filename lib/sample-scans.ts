import { sampleRs } from "@/lib/sample-rs";
import type { Hit } from "@/lib/scans";

const PATTERNS = [
  ["upside", "Upside reversal"],
  ["oops", "Oops reversal"],
  ["reclaim", "10/20/50 reclaim"],
  ["tight3", "3 weeks tight"],
  ["tightlead", "Tight leaders"],
  ["canslim", "CAN SLIM"],
];

/** Demo build only: three made-up scans over the sample stocks, one of each pattern, Tight leaders and CAN SLIM. */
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
      const own = s.builtin === "canslim" ? { qg: 96 - i * 13, yg: 58 - i * 6, rank: 97 - i * 3, high52: -0.8 - i * 2.1 } : s.builtin === "tightlead" ? { now: 1.9 - i * 0.2, usual: 3 + (i % 3) * 0.4, width: 63 - i * 6, high52: -0.6 - i * 1.7 } : s.builtin === "tight3" ? { pivot: Math.round(close * (1.052 - i * 0.012) * 100) / 100, to: 5.2 - i * 1.2, tight: 0.6 + i * 0.3, rise: 24 + i * 7 } : { days: i % 3, range: 68 + i * 7, under: s.builtin === "reclaim" ? null : -0.4 - i * 0.5, vol: 1.1 + i * 0.6 + k };
      hits.push({ screener_id: s.id, symbol: r.symbol, exchange: r.exchange, info: { close, chg: r.dayChange, ...own } });
    }),
  );
  return { scans: [...plain, ...patterns], hits };
}
