import { expect, test } from "@playwright/test";
import { done, filters, named } from "./lists";

// The stock lists show less at first; nothing they had may go missing. Computer and phone.
const phone = (page: import("@playwright/test").Page) => page.viewportSize()!.width < 760;
const WHEN = ["90 days", "This week"];
const LISTS = {
  dot: { filters: [...WHEN, "Stacked EMAs", "RSI 70+", "IPOs", "FnO", "Strong themes", "Themes", /^Channel/], columns: ["GD", "LTP", "EMA order", "Volume", "ADR %", "RSI", "52W High"] },
  breakout: { filters: [...WHEN, "Stacked EMAs", "RSI 70+", "IPOs", "FnO", "Strong themes", "Themes", /^Channel/], columns: ["GD", "Breakout", "LTP", "EMA order", "Volume", "Delta", "ADR %", "RSI", "52W High"] },
  rt: {
    filters: [/^Status/, /^EMA/, "Tight", "Dry-up", "Squeeze", "Inside", "Stacked EMAs", "RSI 70+", "FnO", "Strong themes", "Themes"],
    columns: ["Retest", "Breakout", "LTP", "Trigger", "Stop", "From EMA", "Tight", "Setup", "EMA order", "ADR %", "RSI"],
  },
  rs: {
    filters: [/Trend Score/, /Momentum Score/, /RS Rating/, /^RS NH/, /^RS > P/, /^BG ↑/, /^BG( –| Bullish)/, /^FnO/, "Stacked EMAs", "RSI 70+", "Themes"],
    columns: ["LTP", "Trend", "Mom.", "RS", "1M", "3M", "6M", "9M", "Days", "TT", "RS NH", "RS > P", "Background", "Day vs mkt", "52W High", "EMA order", "Vol", "ADR %", "RSI"],
  },
} as const;

for (const [tab, want] of Object.entries(LISTS)) {
  test(`${tab}: every filter and every column is one tap away, and the choice of columns is kept`, async ({ page }) => {
    await page.goto(`/?tab=${tab}`);
    await expect(page.locator("tbody .symbol").first()).toBeVisible();
    const heads = async () => (await page.locator(".table-scroll thead th").evaluateAll((ths) => ths.map((t) => (t.textContent ?? "").replace(/\s*\d\d:\d\d$/, "").trim()))).filter((t) => t && !/^(Signal|RS line|Status|Open chart)$/.test(t));
    const usual = await heads();
    expect(usual.length).toBeLessThanOrEqual(phone(page) ? 4 : 9);
    // The usual columns fit: nothing to scroll sideways to.
    expect(await page.locator(".table-scroll table").evaluate((t) => t.getBoundingClientRect().width - t.parentElement!.clientWidth)).toBeLessThanOrEqual(1);

    const panel = await filters(page);
    for (const name of want.filters) await expect(panel.getByRole("button", { name: typeof name === "string" ? named(name) : name }).first()).toBeAttached();
    await done(page);

    const columns = page.getByRole("button", { name: "Columns", exact: true });
    await columns.click();
    await page.getByRole("button", { name: "Show all" }).click();
    await done(page);
    expect(await heads()).toEqual(["Stock", ...want.columns]);
    // Every row has a cell under every heading.
    const cells = await page.locator("tbody tr.row").evaluateAll((trs) => new Set(trs.map((t) => t.children.length)).size);
    expect(cells).toBe(1);
    expect(await page.locator("tbody tr.row").first().evaluate((t) => t.children.length)).toBe(await page.locator(".table-scroll thead th").count());
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.reload();
    await expect.poll(heads).toEqual(["Stock", ...want.columns]);
    await columns.click();
    await page.getByRole("button", { name: "Reset", exact: true }).last().click();
    await done(page);
    expect(await heads()).toEqual(usual);
  });
}

test("a filter in use shows beside the button and comes off with a tap", async ({ page }) => {
  test.skip(!phone(page), "phones");
  await page.goto("/?tab=dot");
  const rows = page.locator("tbody .symbol");
  await expect(rows.first()).toBeVisible();
  const panel = await filters(page);
  // The panel's own count: long lists draw a page of rows at a time.
  const found = async () => parseInt(await panel.locator(".lt-found").innerText());
  const all = await found();
  await panel.getByRole("button", { name: named("FnO") }).click();
  await panel.getByRole("button", { name: "Stacked EMAs" }).click();
  await expect.poll(found).toBeLessThan(all);
  await done(page);
  await expect(page.getByRole("button", { name: "Filters 2 on" })).toBeVisible();
  await page.getByRole("button", { name: "Remove filter: Stacked EMAs" }).click();
  await expect(page.getByRole("button", { name: "Filters 1 on" })).toBeVisible();
  await (await filters(page)).getByRole("button", { name: "Clear all" }).click();
  await expect.poll(found).toBe(all);
  await done(page);
  await expect(page.locator(".lt-active")).toHaveCount(0);
});

test("hiding the sorted column takes its sort off; Escape closes a menu first, then the panel", async ({ page }) => {
  test.skip(phone(page), "computer layout");
  await page.goto("/?tab=breakout");
  await page.locator(".table-scroll [data-sort=adr]").click();
  await page.getByRole("button", { name: "Columns", exact: true }).click();
  await page.getByRole("dialog", { name: "Columns" }).getByRole("button", { name: "ADR %" }).click();
  await expect(page.locator(".table-scroll [data-sort=adr]")).toHaveCount(0);
  await expect(page.locator(".table-scroll th[aria-sort=descending]")).toHaveCount(0);
  await done(page);
  await page.setViewportSize({ width: 1000, height: 800 });
  await expect(page.getByRole("button", { name: "More", exact: true })).toBeVisible();
  const panel = await filters(page);
  await panel.getByRole("button", { name: /^Channel/ }).click();
  await expect(panel.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel.getByRole("menu")).toHaveCount(0);
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});

test("Scan: every filter is there, with the ones a scan adds", async ({ page }) => {
  await page.goto("/?tab=scan");
  await expect(page.locator(".scr-table tbody tr").first()).toBeVisible();
  const panel = await filters(page);
  for (const name of ["GD", "GD Breakout", "Stacked EMAs", "RSI 70+", "FnO", "Strong themes", "Themes"]) await expect(panel.getByRole("button", { name: named(name) }).first()).toBeAttached();
  await done(page);
  await page.getByRole("button", { name: "In many scans" }).click();
  for (const name of ["3+ scans", "4+ scans"]) await expect((await filters(page)).getByRole("button", { name: named(name) })).toBeAttached();
});

test("on a computer every list has its filters in the row, always on one line", async ({ page }) => {
  test.skip(phone(page), "computer layout");
  for (const tab of ["dot", "breakout", "rt", "rs", "scan"]) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/?tab=${tab}`);
    await expect(page.locator("tbody tr").first()).toBeVisible();
    const more = page.getByRole("button", { name: /^More/ });
    for (const width of [1728, 1440, 1366, 1280, 1024, 800]) {
      await page.setViewportSize({ width, height: 900 });
      const row = () =>
        page.locator(".filters").evaluate((f) => {
          const chips = [...f.querySelectorAll<HTMLElement>(".lt-strip .chip")];
          const seen = [...f.querySelectorAll<HTMLElement>(".search, .chips > *:not(.lt-strip)"), ...chips.filter((c) => !c.inert)].filter((e) => e.offsetWidth);
          const mids = seen.map((e) => { const b = e.getBoundingClientRect(); return b.top + b.height / 2; });
          const more = [...f.querySelectorAll<HTMLElement>(".chips > .lt-open")].some((e) => e.offsetWidth && e.textContent!.startsWith("More"));
          return { oneLine: Math.max(...mids) - Math.min(...mids) < 4, moreWhenNeeded: chips.some((c) => c.inert) === more, past: Math.max(...seen.map((e) => e.getBoundingClientRect().right)) - f.getBoundingClientRect().right > 1 };
        });
      await expect.poll(row, { message: `${tab} at ${width}` }).toEqual({ oneLine: true, moreWhenNeeded: true, past: false });
      if (width >= 1360) await expect(more).toBeHidden();
      if (width < 900) await expect(more).toBeVisible();
    }
  }
});

test("on a computer a filter shows it is on, and the cross clears them all", async ({ page }) => {
  test.skip(phone(page), "computer layout");
  await page.goto("/?tab=scan");
  const rows = page.locator(".scr-table tbody tr");
  await expect(rows.first()).toBeVisible();
  const all = await rows.count();
  const chip = page.locator(".lt-strip").getByRole("button", { name: "Stacked EMAs" });
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => rows.count()).toBeLessThan(all);
  await page.setViewportSize({ width: 780, height: 800 });
  await page.getByRole("button", { name: "Clear all filters" }).click();
  await expect.poll(() => rows.count()).toBe(all);
  await expect(page.getByRole("button", { name: "Clear all filters" })).toHaveCount(0);
});

test("on small phones no list is wider than the screen, with filters on and the panel open", async ({ page }) => {
  test.skip(!phone(page), "phones");
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 780 });
    for (const tab of ["dot", "breakout", "rt", "rs", "scan"]) {
      await page.goto(`/?tab=${tab}`);
      await expect(page.locator("tbody tr").first()).toBeVisible();
      await (await filters(page)).getByRole("button", { name: "Stacked EMAs" }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${tab} at ${width}`).toBe(width);
      await done(page);
    }
  }
});

test("Strength on a phone: the table / charts switch shows whole beside the filters", async ({ page }) => {
  test.skip(!phone(page), "phones");
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/?tab=rs");
    const toggle = page.locator(".rs-filters .view-toggle");
    await expect(toggle).toBeVisible();
    expect(await toggle.evaluate((t) => t.getBoundingClientRect().right), `${width}`).toBeLessThanOrEqual(width);
  }
});

test("an empty watch list offers the breakouts and the search; the status bar follows the theme", async ({ page, context, baseURL }) => {
  test.skip(!phone(page), "phones");
  await context.addCookies([{ name: "lb_theme", value: "dark", url: baseURL! }]);
  await page.goto("/?tab=watch");
  await expect(page.getByRole("heading", { name: "Your watch list is empty" })).toBeVisible();
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0f1115");
  await page.getByRole("button", { name: "Search a stock" }).tap();
  await expect(page.getByRole("dialog", { name: "Search stocks" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "See today's breakouts" }).tap();
  await expect(page).toHaveURL(/tab=breakout/);
});
