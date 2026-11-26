// The chart page's TypeScript indicators against the scanner's own outputs (tests/fixtures/charts,
// written by the Chart fixtures workflow from the sealed signal engine and scanner/rs.py).
import { expect, test } from "@playwright/test";
import { alignBenchmark, luxrs } from "@/lib/chart/luxrs";
import { deviationChannel, infoValues, luxboom } from "@/lib/chart/luxboom";
import { ema } from "@/lib/chart/pine";
import { dayToTime } from "@/lib/chart/types";
import { toWeekly } from "@/lib/chart/weekly";
import { loadFixtures, toCandles, type EngineSignal } from "./fixtures";

const fixtures = loadFixtures();

/** Our Green Dots and breakouts in the engine's shape, for a direct comparison. */
function ours(c: ReturnType<typeof toCandles>): EngineSignal[] {
  const b = luxboom(c);
  const shade = (i: number) => (b.macd[i] < 0 ? "dark" : "light") as "dark" | "light";
  const out: EngineSignal[] = [];
  for (let i = 0; i < c.close.length; i++) {
    if (b.greenDot[i]) out.push({ kind: "green_dot", index: i, dot_index: i, shade: shade(i) });
    if (b.breakout[i]) out.push({ kind: "breakout", index: i, dot_index: b.breakoutFrom[i], shade: shade(b.breakoutFrom[i]) });
  }
  return out;
}

const pick = (s: EngineSignal[]) =>
  s.map(({ kind, index, dot_index, shade }) => ({ kind, index, dot_index, shade })).sort((a, b) => a.index - b.index || a.kind.localeCompare(b.kind));

test("fixtures are present", () => {
  expect(fixtures.length).toBeGreaterThanOrEqual(10);
});

for (const f of fixtures) {
  test.describe(f.symbol, () => {
    const daily = toCandles(f.candles);

    test("Green Dots and GD Breakouts match the engine (daily)", () => {
      expect(pick(ours(daily))).toEqual(pick(f.signals));
    });

    test("weekly candles and signals match the scanner", () => {
      const wk = toWeekly(daily);
      expect(wk.time).toEqual(f.weekly.candles.date.map(dayToTime));
      for (const k of ["open", "high", "low", "close", "volume"] as const) {
        wk[k].forEach((v, i) => expect(v).toBeCloseTo(f.weekly.candles[k][i] ?? NaN, 6));
      }
      expect(pick(ours(wk))).toEqual(pick(f.weekly.signals));
    });

    test("info values match the scanner (ADR, RSI, 52-week high, EMA order, channel)", () => {
      const b = luxboom(daily);
      const info = infoValues(daily, daily, b);
      const close = (a: number | null, e: number | null) => {
        if (e === null) expect(a).toBeNull();
        else expect(a!).toBeCloseTo(e, 8);
      };
      close(info.adr, f.info.adr_pct);
      close(info.rsi, f.info.rsi);
      close(info.fromHigh52, f.info.from_high52);
      const last = daily.close.length - 1;
      const emas = [10, 20, 50, 200].map((len) => ({ len, v: ema(daily.close, len)[last] })).filter((e) => !Number.isNaN(e.v));
      const order = emas.length >= 2 ? emas.sort((a, b) => b.v - a.v).map((e) => e.len).join(",") : null;
      expect(order).toBe(f.info.ema_order);
      const ch = deviationChannel(daily.close);
      if (f.info.channel === null) expect(ch).toBeNull();
      else {
        expect(ch!.end).toBeCloseTo(f.info.channel[0], 6);
        expect((ch!.start - ch!.end) / 127).toBeCloseTo(f.info.channel[1], 8);
        expect(ch!.sd).toBeCloseTo(f.info.channel[2], 6);
      }
    });

    test("LuxRS matches scanner/rs.py on every session", () => {
      test.skip(!f.rs || !f.benchmark || f.rs.length === 0, "no RS reference");
      const bench = alignBenchmark(daily.time, f.benchmark!.date.map(dayToTime), f.benchmark!.close.map((v) => v ?? NaN));
      const r = luxrs(daily, bench);
      const offset = daily.close.length - f.rs!.length;
      // Under a year of history the chart measures against the high since listing (the scanner
      // shows no RS new highs then): the line must be there from the 20th bar; flags aren't compared.
      const young = daily.close.length < 252;
      if (young) expect(r.rs.slice(19).every((v) => Number.isFinite(v))).toBe(true);
      const mismatches: string[] = [];
      f.rs!.forEach((row, k) => {
        const i = offset + k;
        const near = (a: number, e: number | null) => (e === null ? Number.isNaN(a) : Math.abs(a - e) <= 0.05 + 1e-9);
        if (!near(r.trend[i], row.ts)) mismatches.push(`${row.day} ts ${r.trend[i]} vs ${row.ts}`);
        if (!near(r.momentum[i], row.ms)) mismatches.push(`${row.day} ms ${r.momentum[i]} vs ${row.ms}`);
        for (const [key, mine] of [
          ...(young ? [] : ([["rs_nh", r.rsNewHigh[i]], ["rs_before", r.rsBeforePrice[i]]] as const)),
          ["bg", r.bullBackground[i]],
          ["bg_started", r.bullBackgroundStarted[i]], ["trend_up", r.trendUp[i]], ["strong_bull", r.strongBull[i]],
        ] as const) {
          if (mine !== row[key]) mismatches.push(`${row.day} ${key} ${mine} vs ${row[key]}`);
        }
      });
      expect(mismatches.slice(0, 10)).toEqual([]);
    });
  });
}
