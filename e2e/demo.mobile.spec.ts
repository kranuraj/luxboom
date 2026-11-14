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

test("top bar fits: logo with the tab title, exchange switch and account", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  const bar = page.getByRole("banner");
  const logo = (await bar.getByRole("link", { name: "LuxBoom home" }).boundingBox())!;
  const ex = (await bar.getByRole("group", { name: "Exchange" }).boundingBox())!;
  const account = (await bar.getByLabel("Account menu").boundingBox())!;
  for (const box of [logo, ex, account]) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
  // Nothing overlaps: title, then switch, then account.
  expect(logo.x + logo.width).toBeLessThanOrEqual(ex.x);
  expect(ex.x + ex.width).toBeLessThanOrEqual(account.x);
  // The tab's name shows beside the logo.
  const title = await page.evaluate(() => getComputedStyle(document.querySelector(".topbar .wordmark")!, "::after").content);
  expect(title).toContain("GD Breakout");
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
  await page.getByRole("button", { name: "Search stocks" }).click();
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

test("phone app layout: tabs sit in a bottom bar, search opens from the top bar", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  const bar = page.getByRole("tablist", { name: "Signal" });
  const box = (await bar.boundingBox())!;
  expect(box.y + box.height).toBeGreaterThan(page.viewportSize()!.height - 40);
  // Every tab has its icon and a short name.
  for (const name of ["GD", "GD Breakout", "RT"]) await expect(bar.getByRole("tab", { name, exact: true })).toBeVisible();
  // The search box is hidden until the icon opens it; closing clears it.
  const search = page.getByRole("searchbox", { name: "Search stocks" });
  await expect(search).toBeHidden();
  await page.getByRole("button", { name: "Search stocks" }).click();
  await expect(search).toBeFocused();
  await search.fill("zzzz-no-such-stock");
  await page.getByRole("button", { name: "Close search" }).click();
  await expect(search).toBeHidden();
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  // Switching tabs from the bottom bar.
  await bar.getByRole("tab", { name: "RT", exact: true }).click();
  await expect(bar.getByRole("tab", { name: "RT", exact: true })).toHaveAttribute("aria-selected", "true");
  // Once the filters are pinned, the table box ends above the bar, so the last row isn't hidden.
  await expect(page.locator(".table-scroll tbody .symbol").first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(200);
  // The list runs under the floating bar, and the space after the last row is at least the bar's room.
  const tail = await page.locator(".table-scroll .box-tail").evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom));
  expect(tail).toBeGreaterThanOrEqual(box.height);
});

test("installable: the web app manifest is served", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.status()).toBe(200);
  const m = await res.json();
  expect(m.display).toBe("standalone");
  expect(m.icons.some((i: { sizes: string }) => i.sizes === "512x512")).toBe(true);
});

test("install card: shows on a phone, closes, and stays away on the next visit", async ({ page }) => {
  await page.goto("/?install=1");
  const card = page.getByRole("dialog", { name: "Get the LuxBoom app" });
  await expect(card).toBeVisible({ timeout: 6000 });
  await card.getByRole("button", { name: "Close" }).click();
  await expect(card).toBeHidden();
  const memory = await page.evaluate(() => JSON.parse(localStorage.getItem("lb_install") ?? "{}"));
  expect(memory.dismissed).toBe(1);
});

test("the update countdown sits in the account menu on phones", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  await expect(page.locator(".topbar-end > .clock")).toBeHidden();
  await page.getByLabel("Account menu").click();
  await expect(page.locator(".menu-clock").getByRole("timer")).toBeVisible();
});

test("installable as an app: service worker runs and the app is named LuxBoom", async ({ page, request }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("LuxBoom");
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", "LuxBoom");
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(scope).toMatch(/\/$/);
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.name).toBe("LuxBoom");
  expect(m.short_name).toBe("LuxBoom");
});
