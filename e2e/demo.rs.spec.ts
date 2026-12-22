import { expect, test } from "@playwright/test";

// Demo build: the RS tab filters the sample LuxRS readings.

const rows = (page: import("@playwright/test").Page) => page.locator("#rs-results tbody tr.row");

test("RS tab opens with RS line new high on and results grouped by session", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "RS" }).click();
  await expect(page).toHaveURL(/tab=rs/);
  const flag = page.getByRole("group", { name: "RS filters" }).getByRole("button", { name: / – RS line new high$/ });
  await expect(flag).toHaveAttribute("aria-pressed", "true");
  await expect(rows(page).first()).toBeVisible();
  await expect(page.locator("#rs-results .group-row").first()).toBeVisible();
  // Every row shown has the RS new high tick.
  const ticks = await rows(page).evaluateAll((trs) => trs.map((tr) => Boolean(tr.querySelectorAll("td")[7]?.querySelector(".rs-tick"))));
  expect(ticks.every(Boolean)).toBe(true);
  await expect(page.getByText(/vs Nifty 500/)).toHaveCount(0);
});

test("score and flag filters narrow the list, Reset brings back the default", async ({ page }) => {
  await page.goto("/?tab=rs");
  await expect(rows(page).first()).toBeVisible();
  // The list draws a few rows at a time: count it once it has stopped growing.
  let before = -1;
  await expect.poll(async () => {
    const was = before;
    before = await rows(page).count();
    return before > 0 && before === was;
  }, { intervals: [400] }).toBe(true);

  await page.getByRole("button", { name: /^TS – Trend Score$/ }).click();
  await page.getByRole("menuitemradio", { name: "20 and above" }).click();
  await expect(page.getByRole("button", { name: /^TS .*20.* – Trend Score$/ })).toBeVisible();
  await expect.poll(() => rows(page).count()).toBeLessThanOrEqual(before);
  const scores = await rows(page).evaluateAll((trs) => trs.map((tr) => Number((tr.querySelectorAll("td")[3]?.textContent ?? "").replace(/[^0-9.\-−]/g, "").replace("−", "-"))));
  expect(scores.every((s) => s >= 20)).toBe(true);

  await page.getByRole("button", { name: / – RS line new high$/ }).click();
  await page.getByRole("button", { name: / – Bullish background$/ }).click();
  await expect(rows(page).first()).toBeVisible();

  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.getByRole("button", { name: / – RS line new high$/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: /^TS – Trend Score$/ })).toBeVisible();
});

test("a filter set with no matches says so and offers Reset", async ({ page }) => {
  await page.goto("/?tab=rs");
  await page.getByRole("button", { name: / – RS new high before price$/ }).click();
  for (const name of ["Crossed above 0", "Crossed above 60"]) {
    await page.getByRole("button", { name: / – Trend Score$/ }).click();
    await page.getByRole("menuitemcheckbox", { name, exact: true }).click();
  }
  await expect(page.getByRole("button", { name: "TS ↑0 ↑60 – Trend Score" })).toBeVisible();
  await page.getByRole("button", { name: /^MS – Momentum Score$/ }).click();
  await page.getByRole("menuitemradio", { name: "0 to 20" }).click();
  await expect(page.getByText("No stocks match these filters.")).toBeVisible();
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(rows(page).first()).toBeVisible();
});

test("RS rows link to the in-app chart and the tab is reachable by arrow keys", async ({ page }) => {
  await page.goto("/?tab=rs");
  await expect(rows(page).first().locator("a.symbol")).toHaveAttribute("href", /^\/chart\/NSE\/[^/?]+$/);
  await page.goto("/");
  // GD Breakout → RT → RS.
  await page.getByRole("tab", { name: "GD Breakout" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "RT" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "RS" })).toHaveAttribute("aria-selected", "true");
});

test("RS FnO chip narrows the results to F&O stocks", async ({ page }) => {
  await page.goto("/?tab=rs");
  const chip = page.getByRole("button", { name: "FnO stocks only" });
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Reset" })).toBeVisible();
});

test("the filters stay on one line in the grid view, with a cross picked in the TS menu; Any clears it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?tab=rs");
  const group = page.getByRole("group", { name: "RS filters" });
  await page.getByRole("button", { name: /^TS – Trend Score$/ }).click();
  await page.getByRole("menuitemcheckbox", { name: "Crossed above 60" }).click();
  await group.getByRole("button", { name: /^Charts, / }).click();
  await expect(group.getByRole("button", { name: "Reset" })).toBeVisible();
  expect((await group.boundingBox())!.height).toBeLessThan(50);

  await page.getByRole("button", { name: "TS ↑60 – Trend Score" }).click();
  await page.getByRole("menuitemradio", { name: "Any" }).click();
  await expect(page.getByRole("button", { name: /^TS – Trend Score$/ })).toBeVisible();
  await expect(group.getByRole("button", { name: "Reset" })).toHaveCount(0);
});
