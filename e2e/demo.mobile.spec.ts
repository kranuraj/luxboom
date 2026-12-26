import { expect, test } from "@playwright/test";
import { allColumns, done, filters } from "./lists";

// Phone layout (Pixel 7): the page never scrolls sideways, the table does, and the stock stays pinned.

test("with more columns, the table scrolls inside its frame with the stock pinned", async ({ page }) => {
  await allColumns(page);
  await page.goto("/?tab=breakout");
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
  await page.goto("/?tab=breakout");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  const bar = page.getByRole("banner");
  const logo = (await bar.getByRole("link", { name: "LuxBoom home" }).boundingBox())!;
  const ex = (await bar.getByRole("group", { name: "Exchange" }).boundingBox())!;
  const account = (await bar.getByRole("button", { name: "Search stocks" }).boundingBox())!;
  for (const box of [logo, ex, account]) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
  // Nothing overlaps: title, then switch, then account.
  expect(logo.x + logo.width).toBeLessThanOrEqual(ex.x);
  expect(ex.x + ex.width).toBeLessThanOrEqual(account.x);
  // The tab's name shows beside the logo.
  const title = await page.evaluate(() => getComputedStyle(document.querySelector(".topbar .wordmark")!, "::after").content);
  expect(title).toContain("Stocks");
});

test("columns stay put when filters change the rows", async ({ page }) => {
  await page.goto("/?tab=breakout");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  const widths = () => page.getByRole("columnheader").evaluateAll((ths) => ths.map((th) => Math.round(th.getBoundingClientRect().width)));
  const before = await widths();
  // Filters that keep some rows on screen (an empty result hides the table).
  await (await filters(page)).getByRole("button", { name: /^Channel/ }).click();
  await page.getByRole("menuitemradio", { name: "3", exact: true }).click();
  await done(page);
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  await expect.poll(widths).toEqual(before);
  await page.getByRole("button", { name: "Search stocks" }).click();
  await page.getByRole("searchbox", { name: "Search stocks" }).fill("A");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  await expect.poll(widths).toEqual(before);
});

test("phone: the page scrolls and the column labels stay pinned under the filters", async ({ page }) => {
  await page.goto("/?tab=breakout");
  await page.locator(".row").first().waitFor();
  await expect(page.locator(".pinned-head")).toHaveCount(1);
  const gap = async () =>
    page.evaluate(() => {
      const filters = document.querySelector(".filters")!.getBoundingClientRect();
      const label = document.querySelector(".pinned-head")!.getBoundingClientRect();
      return Math.abs(Math.round(label.top - filters.bottom));
    });
  // The page itself scrolls (so the browser can hide its toolbar); the labels stay under the filters.
  await page.mouse.move(200, 400);
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
  await expect.poll(gap).toBe(0);
  // Sideways, the pinned labels follow the table.
  await page.locator(".table-scroll").evaluate((el) => (el.scrollLeft = 150));
  // Each pinned label sits exactly over its column.
  const offsets = () =>
    page.evaluate(() => {
      const pinned = [...document.querySelectorAll(".pinned-head th")];
      const real = [...document.querySelectorAll(".table-scroll .results-head th")];
      return pinned.map((th, i) => Math.round(th.getBoundingClientRect().x - real[i].getBoundingClientRect().x));
    });
  await expect.poll(async () => (await offsets()).every((d) => d === 0)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
});

test("phone app layout: tabs sit in a bottom bar, search opens from the top bar", async ({ page }) => {
  await page.goto("/?tab=breakout");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  const bar = page.getByRole("navigation", { name: "Sections" });
  const box = (await bar.boundingBox())!;
  expect(box.y + box.height).toBeGreaterThan(page.viewportSize()!.height - 40);
  for (const name of ["Today", "Stocks", "Chart", "Themes", "Menu"]) await expect(bar.getByRole("button", { name, exact: true })).toBeVisible();
  const seg = page.getByRole("group", { name: "Stock lists" });
  // The search box is hidden until the icon opens it; closing clears it.
  const search = page.getByRole("searchbox", { name: "Search stocks" });
  await expect(search).toBeHidden();
  await page.getByRole("button", { name: "Search stocks" }).click();
  await expect(search).toBeFocused();
  await search.fill("-no-such-stock");
  await page.getByRole("button", { name: "Close search" }).click();
  await expect(search).toBeHidden();
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  // Switching setups at the top, and sections from the bottom bar.
  await seg.getByRole("button", { name: "Retest", exact: true }).click();
  await expect(seg.getByRole("button", { name: "Retest", exact: true })).toHaveAttribute("aria-pressed", "true");
  await bar.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("dialog", { name: "Menu" }).getByRole("button", { name: "Watch list" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
  await expect(bar.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-current", "page");
  await bar.getByRole("button", { name: "Themes" }).click();
  await expect(bar.getByRole("button", { name: "Themes" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("list", { name: /^Themes/ })).toBeVisible();
  await bar.getByRole("button", { name: "Stocks" }).click();
  await expect(seg.getByRole("button", { name: "Retest", exact: true })).toHaveAttribute("aria-pressed", "true");
  await bar.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
  await page.getByRole("button", { name: "Close menu" }).click();
  // The page keeps room at the end so the last row scrolls clear of the floating bar.
  const room = await page.evaluate(() => parseFloat(getComputedStyle(document.body).paddingBottom));
  expect(room).toBeGreaterThanOrEqual(box.height);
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

test("the update countdown sits in the Menu page on phones; no account icon up top", async ({ page }) => {
  await page.goto("/?tab=breakout");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  await expect(page.locator(".topbar-end > .clock")).toBeHidden();
  await expect(page.getByLabel("Account menu")).toBeHidden();
  await page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" }).getByRole("timer")).toBeVisible();
});

test("installable as an app: service worker runs and the app is named LuxBoom", async ({ page, request }) => {
  await page.goto("/?tab=breakout");
  await expect(page).toHaveTitle("LuxBoom");
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", "LuxBoom");
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(scope).toMatch(/\/$/);
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.name).toBe("LuxBoom");
  expect(m.short_name).toBe("LuxBoom");
});

test("chart page fits the phone, with a footer of controls along the bottom", async ({ page }) => {
  await page.goto("/chart/NSE/RELIANCE");
  await expect(page.getByTestId("chart").locator("canvas").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByRole("navigation", { name: "Drawing tools" })).toBeHidden();
  const dock = (await page.getByRole("navigation", { name: "Chart controls" }).boundingBox())!;
  const head = (await page.locator(".ct-head").boundingBox())!;
  const chart = (await page.getByTestId("chart").boundingBox())!;
  expect(dock.y).toBeGreaterThan(chart.y + chart.height - 1);
  expect(dock.y + dock.height).toBeLessThanOrEqual(page.viewportSize()!.height + 1);
  expect(chart.y).toBeGreaterThanOrEqual(head.y + head.height - 1);
});

test("chart footer steps through the list it was opened from, and draws with undo (no redo button)", async ({ page, context }) => {
  await page.goto("/?tab=breakout");
  const first = page.locator("tbody .symbol").first();
  const symbol = (await first.innerText()).trim();
  // Phones open the chart in the same page (no new tab).
  await first.tap();
  const chartTab = page;
  await expect(page).toHaveURL(/\/chart\//);
  const dock = chartTab.getByRole("navigation", { name: "Chart controls" });
  await expect(dock.getByRole("button", { name: /Search stocks/ })).toContainText(symbol);
  await expect(dock.getByRole("button", { name: /^Previous:/ })).toHaveCount(0);
  const next = dock.getByRole("button", { name: /^Next:/ });
  const nextSymbol = ((await next.getAttribute("aria-label")) ?? "").replace("Next: ", "");
  await next.tap();
  await expect(chartTab).toHaveURL(new RegExp(`/chart/NSE/${encodeURIComponent(nextSymbol)}$`));
  await expect(dock.getByRole("button", { name: /Search stocks/ })).toContainText(nextSymbol);

  // Drawing tools sit under the pencil; undo removes what was drawn, and there's no redo button.
  await expect(chartTab.getByTestId("chart").locator("canvas").first()).toBeVisible();
  await dock.getByRole("button", { name: "Drawing tools" }).tap();
  await chartTab.getByRole("dialog", { name: "Drawing tools" }).getByRole("button", { name: "Horizontal line", exact: true }).tap();
  const box = (await chartTab.getByTestId("chart").boundingBox())!;
  await chartTab.touchscreen.tap(box.x + box.width * 0.4, box.y + box.height * 0.3);
  const key = `lb_drawings:NSE:${nextSymbol}`;
  const count = () => chartTab.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "[]").length, key);
  await expect.poll(count).toBe(1);
  await dock.getByRole("button", { name: "Undo" }).tap();
  await expect.poll(count).toBe(0);
  await expect(dock.getByRole("button", { name: "Redo" })).toHaveCount(0);
  // The status line sits in the ⋯ menu on phones, not under the chart.
  await expect(chartTab.locator(".ct-foot")).toBeHidden();
  await dock.getByRole("button", { name: "More" }).tap();
  await expect(chartTab.getByRole("dialog", { name: "More" }).getByText(/^(Daily|Weekly) ·/)).toBeVisible();
});

test("two-finger pinch zooms with the fingers and doesn't jump when they lift", async ({ page, context }) => {
  await page.goto("/chart/NSE/APTUS");
  const chart = page.getByTestId("chart");
  await expect(chart.locator("canvas").first()).toBeVisible();
  await expect(page.locator(".ct-loading")).toHaveCount(0);
  const cdp = await context.newCDPSession(page);
  const box = (await chart.boundingBox())!;
  const cx = box.x + box.width * 0.45;
  const cy = box.y + box.height * 0.3;
  const pts = (d: number) => [
    { x: cx - d / 2, y: cy, id: 1 },
    { x: cx + d / 2, y: cy, id: 2 },
  ];
  const space = () => chart.evaluate((el) => Number(el.getAttribute("data-bar-space")));
  const before = await space();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [pts(60)[0]] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts(60) });
  for (let i = 1; i <= 10; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts(60 + i * 6) });
  // Fingers twice as far apart: candles twice as wide.
  await expect.poll(space).toBeGreaterThan(before * 1.9);
  await expect.poll(space).toBeLessThan(before * 2.1);
  // The zoom eases after the fingers for a few frames; wait until it has settled.
  let zoomed = await space();
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(100);
    const now = await space();
    if (now === zoomed) break;
    zoomed = now;
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [pts(120)[1]] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(300);
  expect(await space()).toBeCloseTo(zoomed, 3);
});

test("phone: search sits in the top bar; the bottom bar's chart button opens a chart, and back returns", async ({ page }) => {
  await page.goto("/?tab=breakout");
  await expect(page.locator(".topbar").getByRole("button", { name: "Search stocks" })).toBeVisible();
  await page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name: "Chart" }).tap();
  await expect(page).toHaveURL(/\/chart\/NSE\//);
  await expect(page.getByRole("link", { name: "Back to the screener" })).toBeHidden();
  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Stocks" }).tap();
  // Back to the very list it was opened from (GD Breakout here).
  await expect(page).toHaveURL(/\/\?tab=breakout$/);
  await expect(page.getByRole("group", { name: "Stock lists" }).getByRole("button", { name: "Breakout" })).toHaveAttribute("aria-pressed", "true");
});

test("footer wheels keep working after a switch: timeframe 1D → 1W → 1D, stock next → previous", async ({ page, context }) => {
  await page.goto("/?tab=breakout");
  const first = page.locator("tbody .symbol").first();
  const symbol = (await first.innerText()).trim();
  // Phones open the chart in the same page (no new tab).
  await first.tap();
  const chartTab = page;
  await expect(page).toHaveURL(/\/chart\//);
  await expect(chartTab.getByTestId("chart").locator("canvas").first()).toBeVisible();
  const cdp = await context.newCDPSession(chartTab);
  const swipe = async (selector: string, dy: number) => {
    const b = (await chartTab.locator(selector).first().boundingBox())!;
    const x = b.x + 10;
    const y = b.y + b.height / 2;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 6; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y + (dy * i) / 6 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  // Timeframe: up to 1W, then back down to 1D.
  await swipe(".ct-wheel-tf", -30);
  await expect(chartTab).toHaveURL(/\?tf=W$/);
  await swipe(".ct-wheel-tf", 30);
  await expect(chartTab).toHaveURL(new RegExp(`/chart/NSE/${encodeURIComponent(symbol)}$`));
  // Stock: on to the next, then back again.
  await swipe(".ct-wheel:not(.ct-wheel-tf)", -30);
  await expect(chartTab).not.toHaveURL(new RegExp(`/${encodeURIComponent(symbol)}$`));
  await swipe(".ct-wheel:not(.ct-wheel-tf)", 30);
  await expect(chartTab).toHaveURL(new RegExp(`/chart/NSE/${encodeURIComponent(symbol)}$`));
});

test("phone chart: star at the top right, the bottom ticker opens search with the watch list first; one-tap copy", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/chart/NSE/RELIANCE");
  await expect(page.getByTestId("chart").locator("canvas").first()).toBeVisible();
  await page.locator(".ct-watch-top").getByRole("button", { name: "Add RELIANCE to watch list" }).tap();
  const dock = page.getByRole("navigation", { name: "Chart controls" });
  await expect(dock.getByRole("button", { name: "Watch list" })).toHaveCount(0);
  await dock.getByRole("button", { name: /Search stocks/ }).tap();
  await page.getByRole("tab", { name: /Watchlist/ }).tap();
  await expect(page.locator(".ss-row", { hasText: "RELIANCE" })).toBeVisible();
  await page.getByRole("button", { name: "Close search" }).tap();
  await dock.getByRole("button", { name: "Copy chart" }).tap();
  await expect(page.getByText("Chart image copied")).toBeVisible();
});

test("phones: no crosshair from a tap; a long press shows it and the held finger moves it with the chart still; a tap hides it", async ({ page, context }) => {
  await page.goto("/chart/NSE/RELIANCE");
  await expect(page.getByTestId("chart").locator("canvas").first()).toBeVisible();
  await page.waitForFunction(() => Boolean((window as unknown as { __lbChart?: unknown }).__lbChart));
  await expect(page.locator(".ct-loading")).toHaveCount(0);
  const cdp = await context.newCDPSession(page);
  const r = (await page.getByTestId("chart").boundingBox())!;
  const x = Math.round(r.x + r.width * 0.45);
  const y = Math.round(r.y + r.height * 0.35);
  type C = { getVisibleRange(): { realFrom: number }; _chartEvent: { _touchCoordinate: { x: number; y: number } | null } };
  const first = () => page.evaluate(() => (window as unknown as { __lbChart: C }).__lbChart.getVisibleRange().realFrom);
  const cross = () => page.evaluate(() => (window as unknown as { __lbChart: C }).__lbChart._chartEvent._touchCoordinate);
  const tap = async (tx: number, ty: number) => {
    await page.touchscreen.tap(tx, ty);
    await page.waitForTimeout(400);
  };
  const drag = async (fx: number, fy: number, dx: number, dy: number) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: fx, y: fy }] });
    for (let k = 1; k <= 10; k++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: fx + (dx * k) / 10, y: fy + (dy * k) / 10 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  // A tap: no crosshair.
  await tap(x, y);
  expect(await cross()).toBeNull();
  const before = await first();
  const yR0 = await page.evaluate(() => JSON.stringify((window as unknown as { __lbChart: { getDrawPaneById(id: string): { getAxisComponent(): { getRange(): unknown } } } }).__lbChart.getDrawPaneById("candle_pane").getAxisComponent().getRange()));
  // A long press: the crosshair under the finger; moving the held finger moves it, the chart stays put.
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await page.waitForTimeout(700);
  const c0 = (await cross())!;
  expect(c0).not.toBeNull();
  for (let k = 1; k <= 10; k++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - 8 * k, y: y + 6 * k }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(300);
  const c1 = (await cross())!;
  expect(c1).not.toBeNull();
  expect(c0.x - c1.x).toBeGreaterThan(60);
  expect(await first()).toBe(before);
  expect(await page.evaluate(() => JSON.stringify((window as unknown as { __lbChart: { getDrawPaneById(id: string): { getAxisComponent(): { getRange(): unknown } } } }).__lbChart.getDrawPaneById("candle_pane").getAxisComponent().getRange()))).toBe(yR0);
  const yRange = () => page.evaluate(() => JSON.stringify((window as unknown as { __lbChart: { getDrawPaneById(id: string): { getAxisComponent(): { getRange(): unknown } } } }).__lbChart.getDrawPaneById("candle_pane").getAxisComponent().getRange()));
  const yBefore = await yRange();
  // Dragged from elsewhere on the chart: the crosshair moves by the finger's movement (mostly up and down).
  await drag(x - 60, y + 80, 100, -140);
  expect(await yRange()).toBe(yBefore);
  const c2 = (await cross())!;
  expect(c2.x - c1!.x).toBeGreaterThan(80);
  expect(await first()).toBe(before);
  await page.screenshot({ path: "test-results/crosshair-phone.png" });
  // A tap puts it away; then a drag scrolls.
  await tap(x, y);
  expect(await cross()).toBeNull();
  await drag(x, y, 150, 0);
  await expect.poll(first).toBeLessThan(before - 3);
});

test("a pinch zooms smoothly: shaky fingers never make the candles jump back and forth", async ({ page }) => {
  await page.goto("/chart/NSE/RELIANCE");
  await expect(page.locator(".ct-loading")).toHaveCount(0);
  const box = (await page.getByTestId("chart").boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const cy = box.y + box.height * 0.3;
  const cx = box.x + box.width * 0.5;
  const at = (d: number) => [{ x: cx - d, y: cy, id: 0 }, { x: cx + d, y: cy + 2, id: 1 }];
  const space = () => page.evaluate(() => (window as unknown as { __lbChart: { getBarSpace(): number } }).__lbChart.getBarSpace());
  const yRange = () => page.evaluate(() => JSON.stringify((window as unknown as { __lbChart: { getDrawPaneById(id: string): { getAxisComponent(): { getRange(): unknown } } } }).__lbChart.getDrawPaneById("candle_pane").getAxisComponent().getRange()));
  const auto = () => page.evaluate(() => (window as unknown as { __lbChart: { getDrawPaneById(id: string): { getAxisComponent(): { getAutoCalcTickFlag(): boolean } } } }).__lbChart.getDrawPaneById("candle_pane").getAxisComponent().getAutoCalcTickFlag());
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(40) });
  const y0 = await yRange();
  const seen: number[] = [];
  const ys = new Set<string>();
  for (let k = 0; k <= 20; k++) {
    // Fingers closing, with a pixel or two of wobble each step (as real fingers do).
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(40 - k * 1.2 + (k % 2 ? 1.5 : -1.5)) });
    await page.waitForTimeout(20);
    seen.push(await space());
    ys.add(await yRange());
  }
  // The price scale holds still while zooming (no candles jumping up and down) ...
  expect([...ys]).toEqual([y0]);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  // ... and fits the candles again once the fingers lift.
  await expect.poll(auto).toBe(true);
  // Zooming out only ever narrows the candles; it never widens them again on a wobble.
  for (let k = 1; k < seen.length; k++) expect(seen[k], `step ${k}`).toBeLessThanOrEqual(seen[k - 1] + 1e-3);
  expect(seen[seen.length - 1]).toBeLessThan(seen[0]);
});

test("phone: Object tree under More → Settings, with its layers", async ({ page }) => {
  await page.goto("/chart/NSE/RELIANCE");
  await expect(page.getByTestId("chart").locator("canvas").first()).toBeVisible();
  await page.getByRole("navigation", { name: "Chart controls" }).getByRole("button", { name: "More" }).tap();
  await page.getByRole("button", { name: "Object tree" }).tap();
  const sheet = page.getByRole("dialog", { name: "Object tree" });
  await expect(sheet.locator(".ot-row", { hasText: "RELIANCE" })).toBeVisible();
  await expect(sheet.locator(".ot-row", { hasText: "LuxBoom" })).toBeVisible();
  await page.screenshot({ path: "test-results/object-tree-phone.png" });
});

test("phone: drawing sheet in three columns, starred tools on top, search", async ({ page }) => {
  await page.goto("/chart/NSE/RELIANCE");
  await expect(page.getByTestId("chart").locator("canvas").first()).toBeVisible();
  await page.getByRole("navigation", { name: "Chart controls" }).getByRole("button", { name: "Drawing tools" }).tap();
  const sheet = page.getByRole("dialog", { name: "Drawing tools" });
  await sheet.getByRole("button", { name: "Add Rectangle to favourites" }).tap();
  await page.waitForTimeout(300);
  const favs = sheet.getByRole("region", { name: "Favourites" });
  await expect(favs.getByRole("button", { name: "Rectangle", exact: true })).toBeVisible();
  // Three tiles a row.
  const tops = await sheet.getByRole("region", { name: "All tools" }).locator(".ct-draw-tile").evaluateAll((els) => els.slice(0, 4).map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(tops[0]).toBe(tops[2]);
  expect(tops[3]).toBeGreaterThan(tops[0]);
  await sheet.getByRole("searchbox", { name: "Search drawing tools" }).fill("fib");
  await expect(sheet.locator(".ct-draw-pick")).toHaveCount(1);
  await page.screenshot({ path: "test-results/draw-sheet-phone.png" });
});

test("phone: the drawing toolbar opens in its saved place without sliding", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("lb_db_pos", JSON.stringify({ x: 0.6, y: 0.3 }));
    // Every place the bar is seen at, frame by frame.
    const seen: string[] = [];
    (window as unknown as { barSeen: string[] }).barSeen = seen;
    const look = () => {
      const r = document.querySelector(".db")?.getBoundingClientRect();
      if (r) seen.push(`${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}`);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto("/chart/NSE/RELIANCE");
  const chart = page.getByTestId("chart");
  await expect(chart.locator("canvas").first()).toBeVisible();
  await page.getByRole("navigation", { name: "Chart controls" }).getByRole("button", { name: "Drawing tools" }).tap();
  await page.getByRole("dialog", { name: "Drawing tools" }).getByRole("button", { name: "Rectangle", exact: true }).tap();
  await expect(page.getByRole("dialog", { name: "Drawing tools" })).toBeHidden();
  const b = (await chart.boundingBox())!;
  await page.touchscreen.tap(b.x + 120, b.y + 150);
  await page.waitForTimeout(400);
  await page.touchscreen.tap(b.x + 230, b.y + 260);
  await page.waitForTimeout(600);
  const bar = page.getByRole("toolbar", { name: "Drawing style" });
  if (!(await bar.isVisible())) await page.touchscreen.tap(b.x + 175, b.y + 200);
  await expect(bar).toBeVisible();
  await page.waitForTimeout(600);
  const places = await page.evaluate(() => [...new Set((window as unknown as { barSeen: string[] }).barSeen)]);
  expect(places).toHaveLength(1);
  const box = (await bar.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test("phone search: looks through every stock, shows the stock opening, and stays open if it can't be loaded", async ({ page }) => {
  let fail = true;
  await page.route("**/chart/data?**", async (r) => {
    if (fail) return r.fulfill({ json: { ok: false, reason: "none" } });
    await new Promise((f) => setTimeout(f, 700));
    await r.continue();
  });
  await page.goto("/chart/NSE/RELIANCE");
  await expect(page.getByTestId("chart").locator("canvas").first()).toBeVisible();
  const open = page.getByRole("navigation", { name: "Chart controls" }).getByRole("button", { name: /Search stocks/ });
  await open.tap();
  const search = page.getByRole("dialog", { name: "Search stocks" });
  // On a short list, a stock that isn't in it is still found, under "All stocks".
  await search.getByRole("tab", { name: /^RT/ }).tap();
  const inList = await search.getByRole("option").allInnerTexts();
  const input = search.getByLabel("Search stocks");
  await input.fill("consultancy");
  await expect(search.getByRole("option", { name: /TCS/ })).toBeVisible();
  if (!inList.some((t) => t.includes("TCS"))) await expect(search.getByText("All stocks")).toBeVisible();
  // The ✕ stays on the screen while something is typed.
  const x = (await search.getByRole("button", { name: "Close search" }).boundingBox())!;
  expect(x.x + x.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  // No chart for it: a message, and the search is still there with the words typed.
  await input.press("Enter");
  await expect(page.getByText("No chart for TCS yet")).toBeVisible();
  await expect(search).toBeVisible();
  await expect(input).toHaveValue("consultancy");
  // It loads: a spinner on its row, then the new chart with the search closed.
  fail = false;
  await search.getByRole("option", { name: /TCS/ }).tap();
  await expect(search.getByRole("status", { name: "Opening TCS" })).toBeVisible();
  await expect(search).toBeHidden();
  await expect(page).toHaveURL(/\/chart\/NSE\/TCS/);
});

test("phone ⋯ menu: tiles, the six lists in two rows of three, Indicators opens its sheet", async ({ page }) => {
  await page.goto("/chart/NSE/RELIANCE");
  await expect(page.getByTestId("chart").locator("canvas").first()).toBeVisible();
  await page.getByRole("navigation", { name: "Chart controls" }).getByRole("button", { name: "More" }).tap();
  const menu = page.getByRole("dialog", { name: "More" });
  const lists = menu.locator(".mm-sec", { hasText: "Lists" }).locator(".mm-tile");
  await expect(lists).toHaveCount(6);
  const tops = await lists.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(2);
  await page.waitForTimeout(300);
  await page.screenshot({ path: "test-results/more-menu-phone.png" });
  await menu.getByRole("button", { name: "Indicators" }).tap();
  await expect(page.getByRole("dialog", { name: "Indicators" })).toBeVisible();
});

test("a long pinch never brings up the crosshair, and the zoom stays centred where the fingers landed", async ({ page }) => {
  await page.goto("/chart/NSE/RELIANCE");
  await expect(page.locator(".ct-loading")).toHaveCount(0);
  const box = (await page.getByTestId("chart").boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const cx = box.x + box.width * 0.55;
  const cy = box.y + box.height * 0.35;
  type C = { getChartStore(): { getTimeScaleStore(): { coordinateToFloatIndex(x: number): number }; getTooltipStore(): { getCrosshair(): { x?: number } } }; _chartEvent: { _touchCoordinate: unknown } };
  await page.evaluate((ax) => {
    const w = window as unknown as { __lbChart: C; __rec: number[][] };
    w.__rec = [];
    const f = () => {
      const c = w.__lbChart;
      w.__rec.push([c.getChartStore().getTimeScaleStore().coordinateToFloatIndex(ax), c._chartEvent._touchCoordinate || c.getChartStore().getTooltipStore().getCrosshair().x != null ? 1 : 0]);
      requestAnimationFrame(f);
    };
    f();
  }, cx - box.x);
  // Uneven fingers: the right one moves faster than the left, with a little wobble.
  const at = (d: number, k: number) => [
    { x: cx - d * 0.6 + (k % 3) - 1, y: cy + (k % 2), id: 0 },
    { x: cx + d * 1.4 - (k % 2), y: cy + 10, id: 1 },
  ];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at(30, 0)[0]] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(30, 0) });
  for (let k = 0; k < 50; k++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(30 + k * 2, k) });
    await page.waitForTimeout(16);
  }
  for (let k = 50; k > 0; k--) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(30 + k * 2, k) });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(200);
  const rec = await page.evaluate(() => (window as unknown as { __rec: number[][] }).__rec);
  expect(rec.length).toBeGreaterThan(30);
  expect(rec.filter((r) => r[1]).length).toBe(0);
  const idx = rec.map((r) => r[0]);
  expect(Math.max(...idx) - Math.min(...idx)).toBeLessThan(1);
});

test("phone chart settings: the same bottom sheet as the ⋯ menu", async ({ page }) => {
  await page.goto("/chart/NSE/RELIANCE");
  await expect(page.getByTestId("chart").locator("canvas").first()).toBeVisible();
  await page.getByRole("navigation", { name: "Chart controls" }).getByRole("button", { name: "More" }).tap();
  await page.getByRole("dialog", { name: "More" }).getByRole("button", { name: "Chart settings" }).tap();
  const sheet = page.getByRole("dialog", { name: "Chart settings" });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator(".mm-grab")).toBeVisible();
  await page.waitForTimeout(300); // the slide-up
  const box = (await sheet.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(Math.round(box.y + box.height)).toBe(vp.height);
  expect(box.width).toBe(vp.width);
  expect(await sheet.evaluate((e) => getComputedStyle(e).borderTopLeftRadius)).toBe("18px");
  await page.screenshot({ path: "test-results/chart-settings-phone.png" });
  await page.getByRole("button", { name: "Close chart settings" }).tap();
  await expect(sheet).toBeHidden();
});

test("phone ⋯ menu: Indicators, Object tree and every list open as the same bottom sheet as the menu", async ({ page }) => {
  await page.goto("/chart/NSE/RELIANCE");
  await expect(page.getByTestId("chart").locator("canvas").first()).toBeVisible();
  const vp = page.viewportSize()!;
  const more = () => page.getByRole("navigation", { name: "Chart controls" }).getByRole("button", { name: "More" }).tap();
  for (const [tile, name, shot] of [
    ["Indicators", "Indicators", "ind"],
    ["Object tree", "Object tree", "tree"],
    ["Watch list", "Watch list", "watch"],
    ["GD Breakout", "GD Breakout", "list"],
  ] as const) {
    await more();
    await page.getByRole("dialog", { name: "More" }).getByRole("button", { name: tile, exact: true }).tap();
    const sheet = page.getByRole("dialog", { name });
    await expect(sheet).toBeVisible();
    await expect(sheet.locator(".mm-grab")).toBeVisible();
    await page.waitForTimeout(300);
    const box = (await sheet.boundingBox())!;
    expect(Math.round(box.y + box.height)).toBe(vp.height);
    expect(box.width).toBe(vp.width);
    expect(await sheet.evaluate((e) => getComputedStyle(e).borderTopLeftRadius)).toBe("18px");
    await page.screenshot({ path: `test-results/sheet-${shot}-phone.png` });
    await sheet.locator(".mm-close").tap();
    await expect(sheet).toBeHidden();
  }
});

test("phone: the list picker (scans, watch lists) stays on one scrolling line with the chosen one in view", async ({ page }) => {
  await page.addInitScript(() => {
    const names = ["Swing ideas", "Breakouts to watch", "Long term", "Results week", "Banks", "Defence names", "Small caps"];
    localStorage.setItem("lb_watchlists", JSON.stringify(names.map((name, i) => ({ id: `l${i}`, name, items: [{ exchange: "NSE", symbol: `S${i}` }] }))));
    localStorage.setItem("lb_watchlist_active", "l6");
  });
  await page.goto("/?tab=watch");
  const row = page.getByRole("group", { name: "Watch lists" });
  await expect(row.getByRole("button", { name: "Small caps" })).toBeInViewport({ ratio: 1 });
  expect((await row.boundingBox())!.height).toBeLessThan(45);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await row.getByRole("button", { name: "Banks" }).click();
  await expect(row.getByRole("button", { name: "Banks" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("link", { name: /S4/ })).toBeVisible();
});

test("RS: every TS choice can be reached on a short phone, above the bottom bar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 520 });
  await page.goto("/?tab=rs");
  await (await filters(page)).getByRole("button", { name: /^TS – Trend Score$/ }).click();
  const last = page.getByRole("menuitemradio", { name: "20 to 30" });
  await last.scrollIntoViewIfNeeded();
  await last.click();
  await expect(page.getByRole("button", { name: "TS 20–30 – Trend Score" })).toBeVisible();
});

test("bottom bar: a tap reacts before the next page arrives, loads the chart once, and goes back without the server", async ({ page }) => {
  const nav = page.getByRole("navigation", { name: "Sections" });
  await page.goto("/?tab=dot");
  await expect(page.locator("tr.row").first()).toBeVisible();
  const depth = await page.evaluate(() => history.length);
  // Whole pages asked for (not the router's light outline requests).
  const asked: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.searchParams.has("_rsc") && !r.headers()["next-router-prefetch"]) asked.push(u.pathname);
  });
  let release = () => {};
  const held = new Promise<void>((ok) => (release = ok));
  await page.route(/\/chart\/NSE\/.*_rsc/, async (route) => {
    await held;
    await route.continue();
  });

  await nav.getByRole("button", { name: "Chart" }).tap();
  // The chart's answer is held back, yet the bar has moved and the wait shows.
  await expect(nav.getByRole("button", { name: "Chart" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".pnav-wait")).toBeVisible();
  await expect(page).toHaveURL(/tab=dot/);
  release();
  await expect(page).toHaveURL(/\/chart\/NSE\//);
  await expect(page.locator(".pnav-wait")).toHaveCount(0);
  expect(asked.filter((a) => a.startsWith("/chart/"))).toHaveLength(1);
  expect(await page.evaluate(() => history.length)).toBe(depth + 1);

  asked.length = 0;
  await nav.getByRole("link", { name: "Stocks" }).tap();
  await expect(page).toHaveURL(/tab=dot/);
  await expect(page.locator("tr.row").first()).toBeVisible();
  expect(asked.filter((a) => a === "/")).toEqual([]);
});

test("bottom bar: while a chart is on its way, any other section opens at once, and the chart stays away", async ({ page }) => {
  const nav = page.getByRole("navigation", { name: "Sections" });
  let release = () => {};
  const held = new Promise<void>((ok) => (release = ok));
  await page.route(/\/chart\/NSE\/.*_rsc/, async (route) => {
    await held;
    await route.continue().catch(() => undefined);
  });
  await page.goto("/?tab=dot");
  await expect(page.locator("tr.row").first()).toBeVisible();
  await nav.getByRole("button", { name: "Chart" }).tap();
  await expect(page.locator(".pnav-wait")).toBeVisible();
  await nav.getByRole("button", { name: "Themes" }).tap();
  await expect(page.locator(".pnav-wait")).toHaveCount(0);
  await expect(page.getByRole("list", { name: /^Themes/ })).toBeVisible();
  await nav.getByRole("button", { name: "Chart" }).tap();
  // The section it was tapped from calls it off too.
  await nav.getByRole("button", { name: "Themes" }).tap();
  await expect(page.locator(".pnav-wait")).toHaveCount(0);
  release();
  await page.waitForTimeout(1200);
  await expect(page).toHaveURL(/tab=themes/);
  await expect(nav.getByRole("button", { name: "Themes" })).toHaveAttribute("aria-current", "page");
});

test("the Chart tab is ready before the tap, and every tab away from the chart too", async ({ page }) => {
  const nav = page.getByRole("navigation", { name: "Sections" });
  const got = page.waitForResponse((r) => /\/chart\/NSE\/.*_rsc/.test(r.url()) && !r.request().headers()["next-router-prefetch"]);
  await page.goto("/?tab=dot");
  await (await got).finished();
  const asked: string[] = [];
  page.on("request", (r) => r.url().includes("_rsc") && !r.headers()["next-router-prefetch"] && asked.push(new URL(r.url()).pathname));
  await nav.getByRole("button", { name: "Chart" }).tap();
  await expect(page).toHaveURL(/\/chart\/NSE\//);
  await expect(page.getByTestId("chart").locator("canvas").first()).toBeVisible();
  expect(asked.filter((a) => a.startsWith("/chart/"))).toEqual([]);
  await page.waitForLoadState("networkidle");
  asked.length = 0;
  await nav.getByRole("link", { name: "Themes" }).tap();
  await expect(page.getByRole("list", { name: /^Themes/ })).toBeVisible();
  expect(asked.filter((a) => a === "/")).toEqual([]);
});

test("the bottom bar's five icons are the same size to the eye", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".pnav-item > svg")).toHaveCount(5);
  const sizes = await page.locator(".pnav-item > svg").evaluateAll((all) => all.map((svg) => {
    const r = [...svg.children].map((c) => (c as SVGGraphicsElement).getBBox());
    const w = Math.max(...r.map((b) => b.x + b.width)) - Math.min(...r.map((b) => b.x));
    const h = Math.max(...r.map((b) => b.y + b.height)) - Math.min(...r.map((b) => b.y));
    return Math.max(w, h);
  }));
  expect(sizes).toHaveLength(5);
  expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(2.1);
});

test("bottom bar: the highlight follows a finger along the bar and opens the section it is let go on", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const bar = page.getByRole("navigation", { name: "Sections" });
  const item = (name: string) => bar.getByLabel(name, { exact: true });
  const mid = async (name: string) => {
    const b = (await item(name).boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const lens = async () => {
    const b = (await bar.locator(".pnav-lens").boundingBox())!;
    return b.x + b.width / 2;
  };
  const touch = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", at?: { x: number; y: number }) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [at] : [] });
  const draw = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
    for (let i = 1; i <= 8; i++) await send("touchMove", { x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 });
  };
  await expect(item("Today")).toHaveAttribute("aria-current", "page");
  const [today, chart, themes] = [await mid("Today"), await mid("Chart"), await mid("Themes")];

  // Drawn away and back again: still on Today.
  await send("touchStart", today);
  await draw(today, chart);
  await expect(item("Chart")).toHaveAttribute("data-under", "true");
  await expect.poll(async () => Math.abs((await lens()) - chart.x)).toBeLessThan(3);
  await draw(chart, today);
  await send("touchEnd");
  await expect(bar).not.toHaveAttribute("data-held", "");
  await expect(item("Today")).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(/\/$/);

  // Let go on Themes: Themes opens, and the highlight rests there.
  await send("touchStart", today);
  await draw(today, themes);
  await send("touchEnd");
  await expect(page).toHaveURL(/tab=themes/);
  await expect(item("Themes")).toHaveAttribute("aria-current", "page");
  await expect.poll(async () => Math.abs((await lens()) - themes.x)).toBeLessThan(2);
  // A tap straight after a drag still counts.
  await item("Stocks").tap();
  await expect(item("Stocks")).toHaveAttribute("aria-current", "page");
});

test("Scans: a wide scan slides sideways only, and the stock names stay put", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto("/?tab=scan");
  const box = page.locator(".scr-table-wrap");
  for (const scan of ["Tight leaders", "3 weeks tight"]) {
    await page.getByRole("group", { name: "Scans" }).getByRole("button", { name: scan, exact: true }).click();
    await expect(box).toBeVisible();
    // Each scan starts at its first column.
    await expect.poll(() => box.evaluate((e) => [e.scrollLeft, e.hasAttribute("data-moved")])).toEqual([0, false]);
    const name = box.locator("tbody td").first();
    const before = (await name.boundingBox())!;
    const moved = await box.evaluate((e) => {
      e.scrollTo(150, 50);
      return [e.scrollLeft, getComputedStyle(e).overflowY];
    });
    expect(moved).toEqual([150, "hidden"]);
    expect(Math.abs((await name.boundingBox())!.x - before.x)).toBeLessThan(1.5);
    await expect(box).toHaveAttribute("data-moved", "");
    // The numbers have room beside the name.
    expect(before.width).toBeLessThan(230);
  }
});

test("the bar's glass and highlight stay inside the bar on every page, so nothing covers the chart", async ({ page }) => {
  for (const size of [{ width: 390, height: 844 }, { width: 390, height: 664 }, { width: 360, height: 640 }]) {
    await page.setViewportSize(size);
    for (const path of ["/", "/?tab=breakout", "/chart/NSE/HAL", "/help"]) {
      await page.goto(path);
      await expect(page.locator(".ct-waiting")).toHaveCount(0); // the chart's loading frame gives way to the chart
      await expect(page.locator(".pnav-lens")).toHaveCount(1);
      await expect(page.locator(".pnav-lens")).toBeVisible();
      const [bar, lens, glass] = await page.locator(".pnav").evaluate((e) => {
        const g = getComputedStyle(e, "::before");
        return [e.getBoundingClientRect().height, e.querySelector(".pnav-lens")!.getBoundingClientRect().height, parseFloat(g.height)];
      });
      expect(bar, path).toBeLessThan(70);
      expect(lens, path).toBeLessThan(bar);
      // The pane reaches 40px past the bar and is cut back to its shape.
      expect(Math.abs(glass - bar - 80), path).toBeLessThan(2);
    }
  }
});

test("the bars are glass, and solid for people who ask for less transparency", async ({ page }) => {
  await page.goto("/?tab=breakout");
  const look = () => page.evaluate(() => {
    const alpha = (c: string) => Number(/\/ ([\d.]+)\)|rgba\(.*, ([\d.]+)\)/.exec(c)?.slice(1).find(Boolean) ?? 1);
    return [alpha(getComputedStyle(document.querySelector(".pnav")!, "::before").backgroundColor), alpha(getComputedStyle(document.querySelector(".topbar")!, "::before").backgroundColor)];
  });
  await expect(page.locator(".pnav")).toBeVisible();
  for (const a of await look()) expect(a).toBeLessThan(0.85);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  expect((await look())[0]).toBeGreaterThan(0.95);
  expect(await page.locator(".topbar").evaluate((e) => getComputedStyle(e).backgroundColor)).not.toMatch(/, 0\)|\/ 0\)/);
});

test("the bottom bar looks the same and sits in the same spot on every page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const seen: Record<string, string> = {};
  for (const path of ["/", "/?tab=breakout", "/?tab=themes", "/?tab=watch", "/chart/NSE/HAL", "/model-book", "/profile", "/help", "/admin"]) {
    await page.goto(path);
    const bar = page.getByRole("navigation", { name: "Sections" });
    await expect(bar).toBeVisible();
    await expect(bar.locator(".pnav-item")).toHaveCount(5);
    seen[path] = await bar.evaluate((e) => {
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      return [r.left, r.top, r.width, r.height, s.borderRadius, getComputedStyle(e, "::before").backgroundColor, s.boxShadow].join(" ");
    });
    // The disclaimer and links are in the Menu, not under every page.
    await expect(page.locator("footer.footer:visible")).toHaveCount(0);
  }
  expect(new Set(Object.values(seen)).size, JSON.stringify(seen, null, 1)).toBe(1);
});

test("the bar on Model Book leads to the lists, the last chart and the Menu", async ({ page }) => {
  for (const [name, url] of [["Stocks", /tab=/], ["Chart", /\/chart\//], ["Menu", /./]] as const) {
    await page.goto("/model-book");
    await page.getByRole("navigation", { name: "Sections" }).getByLabel(name, { exact: true }).tap();
    await expect(page).not.toHaveURL(/model-book/);
    await expect(page).toHaveURL(url);
  }
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
});

test("the open section's icon, tapped again, goes to the top of the page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const bar = page.getByRole("navigation", { name: "Sections" });
  for (const [path, name] of [["/", "Today"], ["/?tab=breakout", "Stocks"], ["/?tab=themes", "Themes"], ["/help", "Menu"], ["/model-book", "Menu"]]) {
    await page.goto(path);
    await expect(bar).toBeVisible();
    await expect.poll(() => page.evaluate(() => { window.scrollTo(0, 5000); return window.scrollY; })).toBeGreaterThan(100);
    await bar.getByLabel(name, { exact: true }).tap();
    await expect.poll(() => page.evaluate(() => window.scrollY), { message: path }).toBe(0);
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(path);
  }
  // Already at the top, Menu opens the Menu.
  await bar.getByLabel("Menu", { exact: true }).tap();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu).toBeVisible();
  await expect(menu.getByText(/not investment advice/)).toBeAttached();
  for (const name of ["Terms of use", "Privacy"]) await expect(menu.getByRole("link", { name })).toBeAttached();
});

test("the phone's Back closes the Menu and the filters, and steps back through the Menu's pages", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/help");
  await page.goto("/?tab=breakout");
  const bar = page.getByRole("navigation", { name: "Sections" });
  const menu = page.getByRole("dialog", { name: "Menu" });
  await bar.getByLabel("Menu", { exact: true }).tap();
  await expect(menu).toBeVisible();
  await page.goBack();
  await expect(menu).toHaveCount(0);
  await expect(page).toHaveURL(/tab=breakout/);
  // Closed with its own button, it leaves no extra step behind.
  await bar.getByLabel("Menu", { exact: true }).tap();
  await menu.getByRole("button", { name: "Close menu" }).tap();
  await expect(menu).toHaveCount(0);
  await page.getByRole("button", { name: /^Filters/ }).tap();
  const filters = page.getByRole("dialog", { name: "Filters" });
  await expect(filters).toBeVisible();
  await page.goBack();
  await expect(filters).toHaveCount(0);
  await expect(page).toHaveURL(/tab=breakout/);
  // Menu → Watch list → Back: the list again. Menu → Model Book → Back: the Menu again.
  await bar.getByLabel("Menu", { exact: true }).tap();
  await menu.getByRole("button", { name: "Watch list" }).tap();
  await expect(page).toHaveURL(/tab=watch/);
  await page.goBack();
  await expect(page).toHaveURL(/tab=breakout/);
  await expect(bar.getByLabel("Stocks", { exact: true })).toHaveAttribute("aria-current", "page");
  await bar.getByLabel("Menu", { exact: true }).tap();
  await menu.getByRole("link", { name: "Model Book" }).tap();
  await expect(page).toHaveURL(/model-book/);
  await page.goBack();
  await expect(menu).toBeVisible();
  await page.goBack();
  await expect(menu).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/help/);
});

test("Today: the four marks are one size, and a long theme name never pushes the bars out of their card", async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const marks = page.locator(".td-mark");
    await expect(marks).toHaveCount(4);
    // What is drawn, not the box it is in: a star squeezed by another style keeps its box.
    const drawn = await marks.evaluateAll((all) => all.map((m) => m.querySelector("path")!.getBoundingClientRect().width));
    expect(Math.max(...drawn) - Math.min(...drawn), drawn.join(" ")).toBeLessThan(4);
    const card = page.locator(".td-themes");
    await expect(card.locator(".td-bar").first()).toBeVisible();
    const out = await card.evaluate((c) => {
      c.querySelector(".td-bar .td-name")!.textContent = "Contract Research, Development and Manufacturing Services";
      const edge = c.getBoundingClientRect().right - parseFloat(getComputedStyle(c).paddingRight);
      return [...c.querySelectorAll(".td-bar, .td-bar .td-chg")].map((b) => b.getBoundingClientRect().right - edge);
    });
    expect(Math.max(...out)).toBeLessThanOrEqual(0.5);
  }
});

test("the phone's Back closes a chart panel, then leaves the chart", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?tab=breakout");
  await page.locator("tbody .symbol").first().tap();
  await expect(page).toHaveURL(/\/chart\/NSE\//);
  const more = page.getByRole("button", { name: "More", exact: true });
  await expect(more).toBeVisible();
  const first = page.url();
  const sheet = page.locator(".mm-back");
  await more.tap();
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  expect(page.url()).toBe(first);
  // Closed by a tap outside, it leaves no step behind; opened again at once, Back still closes it.
  await more.tap();
  await expect(sheet).toBeVisible();
  await page.mouse.click(195, 60);
  await expect(sheet).toHaveCount(0);
  await more.tap();
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  expect(page.url()).toBe(first);
  // Another stock picked in the search: its address stays, and one Back goes to the list.
  await page.locator(".ct-dock").getByRole("button", { name: /Search stocks$/ }).tap();
  const search = page.getByRole("dialog", { name: "Search stocks" });
  await expect(search).toBeVisible();
  await page.goBack();
  await expect(search).toHaveCount(0);
  await page.locator(".ct-dock").getByRole("button", { name: /Search stocks$/ }).tap();
  await search.locator("input").fill(first.includes("INFY") ? "LUPIN" : "INFY");
  await search.getByRole("option").first().tap();
  await expect(search).toHaveCount(0);
  await expect(page).toHaveURL(first.includes("INFY") ? /LUPIN/ : /INFY/);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(first.includes("INFY") ? /LUPIN/ : /INFY/);
  await page.goBack();
  await expect(page).toHaveURL(/tab=breakout/);
});

test("the phone's Back closes the stock search, on Today and in the lists", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/help");
  await page.goto("/");
  await expect(page.locator(".td-pick").first()).toBeVisible();
  const open = page.locator(".nav-search:visible");
  const search = page.getByRole("dialog", { name: "Search stocks" });
  await open.tap();
  await expect(search).toBeVisible();
  await page.goBack();
  await expect(search).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/");
  // A stock picked there: Back from its chart is Today, in one step.
  await open.tap();
  await search.locator("input").fill("INFY");
  await search.getByRole("option").first().tap();
  await expect(page).toHaveURL(/chart\/NSE\/INFY/);
  await page.goBack();
  await expect(page.locator(".td-pick").first()).toBeVisible();
  await expect(search).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/help/);
  // A list's own search box.
  await page.goto("/?tab=breakout");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  await open.tap();
  const box = page.locator(".filters .search input");
  await expect(box).toBeVisible();
  await box.fill("zzz");
  await page.goBack();
  await expect(box).toBeHidden();
  await expect(box).toHaveValue("");
  await expect(page).toHaveURL(/tab=breakout/);
});

test("list rows: the ticker with its theme, no company name; the edge shadow stays beside the stocks", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const tab of ["dot", "breakout", "rt", "rs"]) {
    await page.goto(`/?tab=${tab}`);
    const rows = page.locator("tbody .row");
    await expect(rows.first()).toBeVisible();
    await expect(page.locator(".stock-sub .stock-theme-tag").first()).toBeVisible();
    await expect(page.locator("tbody .company")).toHaveCount(0);
    const tall = await rows.evaluateAll((all) => all.map((r) => r.getBoundingClientRect().height));
    expect(Math.max(...tall), tab).toBeLessThanOrEqual(46);
  }
  await page.goto("/?tab=dot");
  await page.getByRole("button", { name: /^Columns/ }).tap();
  await page.getByRole("button", { name: "Show all" }).tap();
  await page.getByRole("button", { name: "Done", exact: true }).tap();
  await page.locator(".table-scroll").evaluate((e) => (e.scrollLeft = 130));
  await expect(page.locator(".table-frame")).toHaveAttribute("data-scrolled", "true");
  // The ticker is the point of the row: never cut short.
  expect(await page.locator("tbody .symbol").evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent))).toEqual([]);
  // Nothing in the table draws a strip of its own down the whole list.
  const strips = await page.locator(".table-scroll").evaluate((box) =>
    [...box.querySelectorAll("*")].filter((e) => {
      const s = getComputedStyle(e, "::after");
      return s.content !== "none" && s.display !== "none" && s.position === "absolute" && parseFloat(s.height) > 100;
    }).length,
  );
  expect(strips).toBe(0);
});

test("a refresh keeps the place on every page, Themes too, even when its data comes late", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/?tab=themes", "/?tab=dot", "/?tab=rs", "/"]) {
    await page.goto(path);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight), { message: path }).toBeGreaterThan(1600);
    await page.waitForTimeout(600);
    await page.evaluate(() => window.scrollTo(0, 700));
    await expect.poll(() => page.evaluate(() => Object.keys(sessionStorage).some((k) => k.startsWith("lb_scroll_") && Math.abs(Number(sessionStorage.getItem(k)) - 700) < 3))).toBe(true);
    await page.reload();
    await page.waitForTimeout(1500);
    await expect.poll(() => page.evaluate(() => Math.abs(window.scrollY - 700)), { message: path }).toBeLessThan(12);
    await page.evaluate(() => sessionStorage.clear());
  }
});

test("the Menu page: the card, the times, both tiles and every row, on any phone width", async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/?tab=breakout");
    await page.locator("tbody .watch-star[aria-pressed=false]").first().tap();
    await page.getByRole("navigation", { name: "Sections" }).getByLabel("Menu", { exact: true }).tap();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await expect(menu.getByText("Demo mode")).toBeVisible();
    await expect(menu.getByText("Last update")).toBeVisible();
    await expect(menu.getByRole("timer")).toHaveText(/\d/);
    await expect(menu.getByRole("button", { name: "Watch list" })).toContainText(/\d stock/);
    for (const [name, href] of [["Model Book", "/model-book"], ["Admin", "/admin"], ["Help", "/help"], ["Terms of use", "/terms"], ["Privacy", "/privacy"]])
      await expect(menu.getByRole("link", { name })).toHaveAttribute("href", href);
    await expect(menu.getByRole("button", { name: "Record a video" })).toBeVisible();
    // Nothing is wider than the phone, and no label is cut.
    expect(await menu.evaluate((m) => m.scrollWidth - m.clientWidth)).toBe(0);
    expect(await menu.locator(".pmenu-label").evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent))).toEqual([]);
    // The end clears the floating bar.
    await menu.evaluate((m) => m.scrollTo(0, 9999));
    const end = (await menu.locator(".pmenu-end").boundingBox())!;
    const bar = (await page.locator(".pnav").boundingBox())!;
    expect(end.y + end.height).toBeLessThanOrEqual(bar.y);
    await menu.getByRole("radio", { name: "Dark" }).tap();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await menu.getByRole("radio", { name: "Light" }).tap();
    // Closed before the next width: a reload rightly keeps an open Menu open.
    await menu.getByRole("button", { name: /close/i }).tap();
    await expect(menu).toBeHidden();
  }
});

test("every stock list on a phone: a tap on the price opens the chart; the star, level with the name, only stars", async ({ page }) => {
  for (const tab of ["dot", "breakout", "rt", "rs", "scan"]) {
    await page.goto(`/?tab=${tab}`);
    const row = page.locator("tbody tr").filter({ has: page.locator(".watch-star") }).first();
    const off = await row.evaluate((r) => {
      const name = document.createRange();
      name.selectNodeContents([...r.querySelector("a.symbol, a.scr-stock")!.childNodes].at(-1)!);
      const mid = (b: DOMRect) => b.top + b.height / 2;
      return Math.abs(mid(name.getBoundingClientRect()) - mid(r.querySelector(".watch-star svg")!.getBoundingClientRect()));
    });
    expect(off, `${tab}: star level with the name`).toBeLessThan(1.5);
    // A finger a little beside the star still finds it (a theme name right under it keeps its own taps).
    const star = (await row.locator(".watch-star").boundingBox())!;
    const was = await row.locator(".watch-star").getAttribute("aria-pressed");
    await page.touchscreen.tap(star.x + star.width + 5, star.y + star.height / 2);
    await expect(row.locator(".watch-star")).not.toHaveAttribute("aria-pressed", was!);
    await expect(page).toHaveURL(new RegExp(`tab=${tab}`));
    await row.locator("td", { hasText: /^₹?[\d,]+\.\d\d$/ }).first().tap();
    await expect(page, tab).toHaveURL(/\/chart\//);
  }
});

test("phone: a tap outside ends typing and keeps the words; Done does too", async ({ page }) => {
  await page.goto("/chart/NSE/RELIANCE");
  const chart = page.getByTestId("chart");
  await expect(chart.locator("canvas").first()).toBeVisible();
  const saved = () => page.evaluate(() => (JSON.parse(localStorage.getItem("lb_drawings:NSE:RELIANCE") ?? "[]") as { text?: string }[]).map((d) => d.text));
  const editor = page.getByRole("textbox", { name: "Text on the chart" });
  const b = (await chart.boundingBox())!;
  const write = async (y: number, words: string) => {
    await page.getByRole("navigation", { name: "Chart controls" }).getByRole("button", { name: "Drawing tools" }).tap();
    await page.getByRole("dialog", { name: "Drawing tools" }).getByRole("button", { name: "Text", exact: true }).tap();
    await expect(page.getByRole("dialog", { name: "Drawing tools" })).toBeHidden();
    await page.touchscreen.tap(b.x + 90, b.y + y);
    await expect(editor).toBeFocused();
    await page.keyboard.type(words);
  };
  await write(110, "Base");
  await page.touchscreen.tap(b.x + 220, b.y + 300);
  await expect(editor).toHaveCount(0);
  await expect.poll(saved).toEqual(["Base"]);
  await page.waitForTimeout(600);
  await write(220, "Breakout");
  const done = page.getByRole("button", { name: "Done", exact: true });
  expect((await done.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  await done.tap();
  await expect(editor).toHaveCount(0);
  await expect.poll(saved).toEqual(["Base", "Breakout"]);
});

test("phone: a channel takes three taps, stays where it was drawn, and a finger drags its width", async ({ page }) => {
  await page.goto("/chart/NSE/RELIANCE");
  const chart = page.getByTestId("chart");
  await expect(chart.locator("canvas").first()).toBeVisible();
  await page.getByRole("navigation", { name: "Chart controls" }).getByRole("button", { name: "Drawing tools" }).tap();
  await page.getByRole("dialog", { name: "Drawing tools" }).getByRole("button", { name: "Parallel channel", exact: true }).tap();
  await expect(page.getByRole("dialog", { name: "Drawing tools" })).toBeHidden();
  const b = (await chart.boundingBox())!;
  for (const [x, y] of [[80, 260], [220, 230], [150, 170]]) {
    await page.touchscreen.tap(b.x + x, b.y + y);
    await page.waitForTimeout(600);
  }
  const points = () => page.evaluate(() => (JSON.parse(localStorage.getItem("lb_drawings:NSE:RELIANCE") ?? "[]") as { points: { t: number; v: number }[] }[])[0]?.points ?? []);
  await expect.poll(async () => (await points()).length).toBe(3);
  const first = await points();
  expect(first[2].t).toBe(first[0].t);
  expect(first[2].v).toBeGreaterThan(first[0].v);
  const bar = page.getByRole("toolbar", { name: "Drawing style" });
  await expect(bar.getByRole("button", { name: "Channel lines" })).toBeVisible();
  const box = (await bar.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(box.height).toBeLessThan(60); // one row
  // The upper line's middle, 30 px down.
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, y?: number) => cdp.send("Input.dispatchTouchEvent", { type: type as "touchStart", touchPoints: y === undefined ? [] : [{ x: b.x + 150, y: b.y + y }] });
  await touch("touchStart", 170);
  for (const y of [180, 190, 200]) await touch("touchMove", y);
  await touch("touchEnd");
  await expect.poll(async () => (await points())[2].v).toBeLessThan(first[2].v);
  expect((await points()).slice(0, 2)).toEqual(first.slice(0, 2));
});
