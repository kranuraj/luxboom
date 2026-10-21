import { expect, test } from "@playwright/test";

// Phone layout (Pixel 7): the page never scrolls sideways, the table does, and the stock stays pinned.

test("table scrolls inside its frame with the stock pinned", async ({ page }) => {
  await page.goto("/");
  const firstSymbol = page.locator("tbody .symbol").first();
  await expect(firstSymbol).toBeVisible();

  const page_ = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: window.innerWidth }));
  expect(page_.scroll).toBeLessThanOrEqual(page_.width);

  const scroller = page.getByRole("table").locator("xpath=..");
  const before = (await firstSymbol.boundingBox())!.x;
  await scroller.evaluate((el) => (el.scrollLeft = el.scrollWidth));
  await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  expect((await firstSymbol.boundingBox())!.x).toBe(before);
});

test("top bar fits: logo, exchange switch, countdown and account", async ({ page }) => {
  await page.goto("/");
  const bar = page.getByRole("banner");
  for (const el of [bar.getByRole("group", { name: "Exchange" }), bar.getByRole("timer"), bar.getByLabel("Account menu")]) {
    const box = (await el.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
});
