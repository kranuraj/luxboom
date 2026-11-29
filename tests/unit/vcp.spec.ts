import { test, expect } from "@playwright/test";
import { patterns } from "../../lib/chart/patterns";
import { loadFixtures, toCandles } from "./fixtures";

test("VCP on the real charts: shrinking pullbacks, rising lows, drying volume, breakout above the pivot", () => {
  let count = 0;
  for (const f of loadFixtures()) {
    const c = toCandles(f.candles);
    for (const p of patterns(c).vcp) {
      count++;
      console.log(f.symbol, f.candles.date[p.pts[0][0]], "→", f.candles.date[p.pts[p.pts.length - 1][0]], `${p.depths.length}T`, p.depths.join("/"), "dry", p.dry, p.brk >= 0 ? `BO ${f.candles.date[p.brk]} vol ${p.brkVol}x` : "forming");
      expect(p.depths.length).toBeGreaterThanOrEqual(2);
      for (let k = 1; k < p.depths.length; k++) expect(p.depths[k]).toBeLessThanOrEqual(p.depths[k - 1] * 1.2 + 0.1);
      expect(p.depths[p.depths.length - 1]).toBeLessThanOrEqual(15);
      expect(p.dry).toBeLessThan(1);
      for (let k = 2; k < p.pts.length; k += 2) expect(p.pts[k][1]).toBeLessThanOrEqual(p.pts[k - 2][1] * 1.03 + 1e-9);
      if (p.brk >= 0) expect(c.close[p.brk]).toBeGreaterThan(p.pivot);
    }
  }
  console.log("VCPs:", count);
  expect(count).toBeGreaterThan(0);
});
