import { expect, type Page, test } from "@playwright/test";
import { done, filters } from "./lists";

// Filters, sort and search stay while the member moves around (lib/kept.ts).
const chip = async (page: Page, name: string) => (await filters(page)).locator(".lt-toggle").filter({ hasText: name }).first();
const symbols = (page: Page) => page.locator("tbody .symbol");
const open = async (page: Page, path: string) => {
  await page.goto(path);
  await expect(symbols(page).first()).toBeVisible();
};

test.describe("computer", () => {
  test.beforeEach(({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) < 760, "computer layout");
  });

  test("each tab keeps its own filters, sort and search while switching tabs, and after a reload", async ({ page }) => {
    await open(page, "/?tab=rs");
    const plain = await symbols(page).count();
    await (await chip(page, "Stacked")).click();
    await expect.poll(() => symbols(page).count()).toBeLessThan(plain);
    await page.locator("main .sort-head").last().click();
    const rs = await symbols(page).allInnerTexts();
    await page.locator("#tab-rt").click();
    await expect(symbols(page).first()).toBeVisible();
    await expect(await chip(page, "Stacked")).toHaveAttribute("aria-pressed", "false"); // its own filters
    await (await chip(page, "FnO")).click();
    await page.locator("#tab-rs").click();
    await expect(await chip(page, "Stacked")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => symbols(page).allInnerTexts()).toEqual(rs);
    await page.reload();
    await expect.poll(() => symbols(page).allInnerTexts()).toEqual(rs);
    await page.locator("#tab-rt").click();
    await expect(await chip(page, "FnO")).toHaveAttribute("aria-pressed", "true");
    await page.locator("#tab-breakout").click();
    await page.getByPlaceholder("Search", { exact: true }).fill("A");
    await page.locator("#tab-rs").click();
    await expect(page.getByPlaceholder("Search", { exact: true })).toHaveValue("");
    await page.locator("#tab-breakout").click();
    await expect(page.getByPlaceholder("Search", { exact: true })).toHaveValue("A");
  });

  test("Themes keeps its sort and period", async ({ page }) => {
    await page.goto("/?tab=themes");
    const chips = page.locator("#results button[aria-pressed]");
    await expect(chips.first()).toBeVisible();
    const off = page.locator('#results button[aria-pressed="false"]').first();
    const name = (await off.innerText()).trim();
    await off.click();
    const now = () => page.locator('#results button[aria-pressed="true"]').allInnerTexts();
    const set = await now();
    expect(set.map((t) => t.trim())).toContain(name);
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Stocks" }).click();
    await expect(symbols(page).first()).toBeVisible();
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Themes" }).click();
    await expect.poll(now).toEqual(set);
  });

  test("Back from a chart in a new tab shows the list with its filters, exchange and weekly candles", async ({ page, context }) => {
    await open(page, "/?tab=rs&ex=BSE&tf=w");
    await (await chip(page, "Stacked")).click();
    const opened = context.waitForEvent("page");
    await symbols(page).first().click();
    const chart = await opened;
    await chart.locator(".ct-back").click();
    await expect(chart).toHaveURL(/\/\?tab=rs&ex=BSE&tf=w$/);
    await expect(await chip(chart, "Stacked")).toHaveAttribute("aria-pressed", "true");
  });

  test("the back link on Help returns to the tab last open", async ({ page }) => {
    await open(page, "/?tab=rt");
    await (await chip(page, "Stacked")).click();
    await page.goto("/help");
    await page.getByRole("link", { name: "Back to LuxBoom" }).click();
    await expect(page).toHaveURL(/\?tab=rt$/);
    await expect(await chip(page, "Stacked")).toHaveAttribute("aria-pressed", "true");
  });
});

test("grid view: a click anywhere on a card opens its chart, even with pop-ups blocked; the star only stars", async ({ page, context }) => {
  // A pop-up blocker stops scripted windows; a click on a real link still opens.
  await page.addInitScript(() => { window.open = () => null; });
  await open(page, "/?tab=breakout");
  await page.locator(".view-toggle button").nth(1).click();
  const card = page.locator(".mini-card").nth(1);
  const symbol = (await card.locator(".symbol").innerText()).trim();
  const box = (await card.boundingBox())!;
  for (const [x, y] of [[box.width / 2, box.height - 60], [box.width - 12, 14], [8, box.height - 6]]) {
    const opened = context.waitForEvent("page");
    await card.click({ position: { x, y } });
    const chart = await opened;
    await expect(chart).toHaveURL(new RegExp(`/chart/NSE/${encodeURIComponent(symbol)}`));
    await chart.close();
  }
  await card.locator(".watch-star").click();
  await expect(card.locator(".watch-star")).toHaveAttribute("aria-pressed", "true");
  expect(context.pages()).toHaveLength(1);
});

// The labels once slid down over the day's first stock where the table scrolls sideways.
for (const width of [1150, 1280, 1440, 1920])
  for (const tab of ["breakout", "rt", "rs"])
    test(`${tab} at ${width}px: nothing covers the first stock, and no column is cut off`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await open(page, `/?tab=${tab}`);
      const first = symbols(page).first();
      await expect.poll(() => first.evaluate((el) => {
        const b = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
      })).toBe(true);
      const reach = await page.locator(".table-scroll").evaluate((box) => {
        const table = box.querySelector("table")!;
        const scrolls = ["auto", "scroll"].includes(getComputedStyle(box).overflowX);
        return scrolls || table.getBoundingClientRect().right <= box.getBoundingClientRect().right + 12; // empty padding at most
      });
      expect(reach).toBe(true);
    });

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("phone: filters and search are still there after a chart, with the search box in view", async ({ page }) => {
    await open(page, "/?tab=rs");
    await (await chip(page, "Stacked")).click();
    await done(page);
    await page.getByRole("button", { name: "Search stocks" }).click();
    await page.getByPlaceholder("Search", { exact: true }).fill("A");
    await symbols(page).first().click();
    await page.waitForURL(/\/chart\//);
    await page.goBack();
    await expect(symbols(page).first()).toBeVisible();
    await expect(await chip(page, "Stacked")).toHaveAttribute("aria-pressed", "true");
    await done(page);
    const search = page.getByPlaceholder("Search", { exact: true });
    await expect(search).toBeVisible();
    await expect(search).toHaveValue("A");
    await page.getByRole("button", { name: "Close search" }).click();
    await expect(search).toHaveValue("");
  });

  test("phone: a tap on a small chart opens the big one, and Back returns to the grid", async ({ page }) => {
    await open(page, "/?tab=breakout");
    await page.locator(".view-toggle button").nth(1).tap();
    await page.locator(".mini-card").first().tap({ position: { x: 150, y: 150 } });
    await page.waitForURL(/\/chart\/NSE\//);
    await page.goBack();
    await expect(page.locator(".mini-card").first()).toBeVisible();
  });

  test("phone: the menu opened from a chart does not open again after the next chart", async ({ page }) => {
    await page.goto("/?menu=1&tab=rs");
    await expect(page).toHaveURL(/\/\?tab=rs$/);
  });
});
