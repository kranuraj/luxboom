import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// The 15-minute NSE prices (lib/live-prices.ts), given to the sample-data site by hand.
const fixture = JSON.parse(readFileSync("tests/fixtures/charts/TCS.json", "utf8")) as { candles: { date: string[]; close: number[] } };
const day = fixture.candles.date.at(-1)!;
const close = fixture.candles.close.at(-1)!;
const last = Math.round(close * 101) / 100;

test("newer NSE prices show in the lists with their time, and only for stocks that have one", async ({ page }) => {
  await page.goto("/?tab=breakout");
  const row = page.getByRole("row").filter({ has: page.locator("td.c-close") }).first();
  const before = await row.locator("td.c-close").innerText();
  const symbol = await row.locator("a.symbol").innerText();
  await expect(page.locator(".ltp-at")).toHaveCount(0);
  await page.evaluate(([s, d]) => localStorage.setItem("lb_live_sample", JSON.stringify({ day: d, asOf: "2099-01-01T05:05:00Z", prices: { [s]: [1234.5, 2.5, 1240, 1200] } })), [symbol.trim(), day]);
  await page.reload();
  await expect(row.locator("td.c-close")).toHaveText("₹1,234.50");
  expect(before).not.toContain("1,234.50");
  await expect(page.getByRole("columnheader", { name: "LTP 10:35" })).toBeVisible();
  for (const tab of ["Strength", "Retest"]) {
    await page.getByRole("tab", { name: tab, exact: true }).click();
    await expect(page.getByRole("columnheader", { name: "LTP 10:35" })).toBeVisible();
  }
});

test("the chart's last daily candle follows the newer price; weekly and prices older than the scan don't", async ({ page }) => {
  const put = (asOf: string) =>
    page.evaluate(([d, a, p]) => localStorage.setItem("lb_live_sample", JSON.stringify({ day: d, asOf: a, prices: { TCS: [p, 1, p, p] } })), [day, asOf, last] as const);
  const shown = last.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  await page.goto("/chart/NSE/TCS");
  await put("2020-01-01T05:05:00Z");
  await page.reload();
  await expect(page.locator(".ct-foot")).toBeVisible();
  await expect(page.locator(".ct-foot")).not.toContainText("price 10:35");
  await put("2099-01-01T05:05:00Z");
  await page.reload();
  await expect(page.locator(".ct-foot")).toContainText("price 10:35 (NSE)");
  await expect(page.getByText(shown).first()).toBeVisible();
  await page.getByRole("radio", { name: "W", exact: true }).first().click();
  await expect(page.locator(".ct-foot")).toContainText("Weekly");
  await expect(page.locator(".ct-foot")).not.toContainText("price 10:35");
});
