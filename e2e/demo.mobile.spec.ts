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

test("columns stay put when filters change the rows", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  const widths = () => page.getByRole("columnheader").evaluateAll((ths) => ths.map((th) => Math.round(th.getBoundingClientRect().width)));
  const before = await widths();
  // Filters that keep some rows on screen (an empty result hides the table).
  await page.getByRole("button", { name: /^Channel/ }).click();
  await page.getByRole("menuitemradio", { name: "3", exact: true }).click();
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  await expect.poll(widths).toEqual(before);
  await page.getByRole("searchbox", { name: "Search stocks" }).fill("A");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  await expect.poll(widths).toEqual(before);
});

test("phone: column labels stay pinned under the filters while the list scrolls", async ({ page }) => {
  await page.goto("/");
  await page.locator(".row").first().waitFor();
  const gap = async () =>
    page.evaluate(() => {
      const filters = document.querySelector(".filters")!.getBoundingClientRect();
      const label = document.querySelector(".table-scroll .results-head th:nth-child(2)")!.getBoundingClientRect();
      return Math.abs(Math.round(label.top - filters.bottom));
    });
  // Scroll the page until the filters pin, then the list itself.
  await page.mouse.move(200, 150);
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 300);
  await expect.poll(gap).toBe(0);
  await page.mouse.move(200, 500);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 400);
  await expect.poll(() => page.locator(".table-scroll").evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
  await expect.poll(gap).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
});
