import { sampleRs } from "@/lib/sample-rs";
import type { Hit } from "@/lib/scans";

/** Demo build only: three made-up scans over the sample stocks. */
export function sampleScans() {
  const { rows, meta } = sampleRs("NSE");
  const today = rows.filter((r) => r.day === rows[0]?.day);
  const scans = ["Sample scan A", "Sample scan B", "Sample scan C"].map((name, i) => ({ id: i + 1, name, note: "", builtin: null, last_run: meta.updatedAt }));
  const hits: (Hit & { screener_id: number })[] = today.flatMap((r, i) =>
    scans.filter((_, k) => i % (k + 2) === 0).map((s) => ({ screener_id: s.id, symbol: r.symbol, exchange: r.exchange, info: { close: r.close ?? undefined, chg: r.dayChange, st: r.emaOrder.join() === "10,20,50,200" } })),
  );
  return { scans, hits };
}
