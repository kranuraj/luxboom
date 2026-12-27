import { expect, test, type Page } from "@playwright/test";

// Watch lists (demo: kept in the browser; the demo viewer is an admin, so several lists).
const chart = (page: Page) => page.getByTestId("chart");
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("lb_watchlists") ?? "[]"));


test("star a stock on the screener; it's on the chart's watch list", async ({ page }) => {
  await page.goto("/?tab=breakout");
  const star = page.getByRole("button", { name: /^Add .* to watch list$/ }).first();
  const label = (await star.getAttribute("aria-label"))!;
  const symbol = label.replace(/^Add (.*) to watch list$/, "$1");
  await star.click();
  await expect(page.getByRole("button", { name: `Remove ${symbol} from watch list` }).first()).toBeVisible();
  expect((await saved(page))[0].items).toEqual([expect.objectContaining({ symbol })]);

  await page.goto("/chart/NSE/RELIANCE");
  await expect(chart(page).locator("canvas").first()).toBeVisible();
  const rail = page.getByRole("navigation", { name: "Stock lists" });
  const wl = rail.getByRole("button", { name: "Watch list" });
  if ((await wl.getAttribute("aria-pressed")) !== "true") await wl.click();
  const panel = page.getByRole("complementary", { name: "Watch list" });
  await expect(panel.getByRole("button", { name: new RegExp(`^${symbol}`) })).toBeVisible();
});

test("chart: add from the name's star and by search, rename, remove, switch stocks", async ({ page }) => {
  await page.goto("/chart/NSE/RELIANCE");
  await expect(chart(page).locator("canvas").first()).toBeVisible();
  await page.getByRole("button", { name: "Add RELIANCE to watch list" }).click();
  const wl = page.getByRole("navigation", { name: "Stock lists" }).getByRole("button", { name: "Watch list" });
  if ((await wl.getAttribute("aria-pressed")) !== "true") await wl.click();
  const panel = page.getByRole("complementary", { name: "Watch list" });
  await panel.getByRole("button", { name: "Add a stock" }).click();
  await panel.getByRole("textbox", { name: "Find a stock to add" }).fill("TCS");
  await page.keyboard.press("Enter");
  await expect(panel.getByRole("button", { name: /^TCS/ })).toBeVisible();

  await panel.getByRole("button", { name: "Rename watch list" }).click();
  await panel.getByRole("textbox", { name: "Watch list name" }).fill("Swing ideas");
  await page.keyboard.press("Enter");
  await expect(panel.getByText("Swing ideas")).toBeVisible();

  await panel.getByRole("button", { name: /^TCS/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("TCS");
  await panel.getByRole("button", { name: "Remove RELIANCE" }).click();
  await expect.poll(async () => (await saved(page))[0]).toMatchObject({ name: "Swing ideas", items: [{ symbol: "TCS" }] });
});

test("admins can keep several watch lists", async ({ page }) => {
  await page.goto("/chart/NSE/RELIANCE");
  await expect(chart(page).locator("canvas").first()).toBeVisible();
  await page.getByRole("button", { name: "Add RELIANCE to watch list" }).click();
  const wl = page.getByRole("navigation", { name: "Stock lists" }).getByRole("button", { name: "Watch list" });
  if ((await wl.getAttribute("aria-pressed")) !== "true") await wl.click();
  const panel = page.getByRole("complementary", { name: "Watch list" });
  await panel.getByRole("button", { name: "Watchlist" }).click();
  await panel.getByRole("menuitem", { name: "New watch list" }).click();
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await saved(page)).length).toBe(2);
  // The new list is empty, so the chart's star is free again.
  await expect(page.getByRole("button", { name: "Add RELIANCE to watch list" })).toBeVisible();
});

test("the right strip shows today's GD Breakout list, with stars", async ({ page }) => {
  await page.goto("/chart/NSE/RELIANCE");
  await expect(chart(page).locator("canvas").first()).toBeVisible();
  await page.getByRole("navigation", { name: "Stock lists" }).getByRole("button", { name: "Breakout" }).click();
  const panel = page.getByRole("complementary", { name: "Breakout" });
  await expect(panel.locator(".sp-row").first()).toBeVisible();
  await expect(panel.getByRole("button", { name: /to watch list$/ }).first()).toBeVisible();
});

test("every stock has its star, whole and beside the name: all lists, the charts view and Themes", async ({ page }) => {
  test.setTimeout(60_000);
  // Stars missing, or cut off by the cell they sit in.
  const bad = (cell: string) =>
    page.locator(cell).evaluateAll((cells) =>
      cells
        .filter((c) => {
          const star = c.querySelector(".watch-star")?.getBoundingClientRect();
          const name = c.querySelector("a")?.getBoundingClientRect();
          return !star || !name || name.width < 10 || star.width < 14 || star.left < name.right - 6 || star.right > c.getBoundingClientRect().right + 1;
        })
        .map((c) => c.textContent),
    );
  for (const width of [1440, 1280, 1100, 412]) {
    await page.setViewportSize({ width, height: 800 });
    for (const tab of ["breakout", "dot", "rt", "rs"]) {
      await page.goto(`/?tab=${tab}`);
      await expect(page.locator("tr.row").first()).toBeVisible();
      expect(await bad("tr.row td.c-stock"), `${tab} at ${width}`).toEqual([]);
    }
  }
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.getByRole("button", { name: /^Charts, / }).click();
  await expect(page.locator(".mini-card").first()).toBeVisible();
  expect(await bad(".mini-head")).toEqual([]);
  await page.goto("/?tab=themes");
  await page.getByRole("button", { name: /^Setups/ }).first().click();
  await expect(page.locator(".setups-table tbody tr").first()).toBeVisible();
  expect(await bad(".setups-table tbody td:first-child")).toEqual([]);
});

test("a stock under surveillance carries its badge in the screener and the watch list", async ({ page }) => {
  await page.goto("/?tab=dot");
  const row = page.locator("tr.row", { has: page.getByRole("link", { name: "WIPRO", exact: true }) }).first();
  await expect(row.locator(".flag-tag")).toContainText("ESM 1");
  await row.getByRole("button", { name: /watch/i }).click();
  await page.goto("/?tab=watch");
  await expect(page.locator(".flag-tag").first()).toContainText("ESM 1");
});
