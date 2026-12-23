import { expect, type Page, test } from "@playwright/test";

// Filters, sort and search stay while the member moves around (lib/kept.ts).
const chip = (page: Page, name: string | RegExp) => page.locator("main .chip").filter({ hasText: name }).first();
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
    await chip(page, "Stacked").click();
    await expect.poll(() => symbols(page).count()).toBeLessThan(plain);
    await page.locator("main .sort-head").last().click();
    const rs = await symbols(page).allInnerTexts();
    await page.locator("#tab-rt").click();
    await expect(symbols(page).first()).toBeVisible();
    await expect(chip(page, "Stacked")).toHaveAttribute("aria-pressed", "false"); // its own filters
    await chip(page, "FnO").click();
    await page.locator("#tab-rs").click();
    await expect(chip(page, "Stacked")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => symbols(page).allInnerTexts()).toEqual(rs);
    await page.reload();
    await expect.poll(() => symbols(page).allInnerTexts()).toEqual(rs);
    await page.locator("#tab-rt").click();
    await expect(chip(page, "FnO")).toHaveAttribute("aria-pressed", "true");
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
    await page.locator("#tab-rs").click();
    await expect(symbols(page).first()).toBeVisible();
    await page.locator("#tab-themes").click();
    await expect.poll(now).toEqual(set);
  });

  test("Back from a chart in a new tab shows the list with its filters, exchange and weekly candles", async ({ page, context }) => {
    await open(page, "/?tab=rs&ex=BSE&tf=w");
    await chip(page, "Stacked").click();
    const opened = context.waitForEvent("page");
    await symbols(page).first().click();
    const chart = await opened;
    await chart.locator(".ct-back").click();
    await expect(chart).toHaveURL(/\/\?tab=rs&ex=BSE&tf=w$/);
    await expect(chip(chart, "Stacked")).toHaveAttribute("aria-pressed", "true");
  });

  test("the back link on Help returns to the tab last open", async ({ page }) => {
    await open(page, "/?tab=rt");
    await chip(page, "Stacked").click();
    await page.goto("/help");
    await page.getByRole("link", { name: "Back to LuxBoom" }).click();
    await expect(page).toHaveURL(/\?tab=rt$/);
    await expect(chip(page, "Stacked")).toHaveAttribute("aria-pressed", "true");
  });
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
    await chip(page, "Stacked").click();
    await page.getByRole("button", { name: "Search stocks" }).click();
    await page.getByPlaceholder("Search", { exact: true }).fill("A");
    await symbols(page).first().click();
    await page.waitForURL(/\/chart\//);
    await page.goBack();
    await expect(symbols(page).first()).toBeVisible();
    await expect(chip(page, "Stacked")).toHaveAttribute("aria-pressed", "true");
    const search = page.getByPlaceholder("Search", { exact: true });
    await expect(search).toBeVisible();
    await expect(search).toHaveValue("A");
    await page.getByRole("button", { name: "Close search" }).click();
    await expect(search).toHaveValue("");
  });

  test("phone: the menu opened from a chart does not open again after the next chart", async ({ page }) => {
    await page.goto("/?menu=1&tab=rs");
    await expect(page).toHaveURL(/\/\?tab=rs$/);
  });
});
