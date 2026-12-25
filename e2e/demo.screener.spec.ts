import { expect, test, type Page } from "@playwright/test";
import { allColumns, done, filters } from "./lists";

// Demo build: sample data, no login. Covers the screener a member uses every day.

const stockRows = (page: Page) => page.getByRole("row").filter({ has: page.getByRole("cell") });
// A list paints its first screenful at once and the rest a moment later: wait for all of it.
const settled = (page: Page) => page.waitForTimeout(300);
const headers = async (page: Page) =>
  (await page.getByRole("columnheader").allInnerTexts()).map((t) => t.trim()).filter((t) => t && !/^(Signal|Open chart)$/.test(t));

test.beforeEach(async ({ page }) => {
  await allColumns(page);
  await page.goto("/?tab=breakout");
  await expect(stockRows(page).first()).toBeVisible();
  await settled(page);
});

test("opens on GD Breakout with its columns", async ({ page }) => {
  await expect(page.getByRole("tab", { name: "Breakout" })).toHaveAttribute("aria-selected", "true");
  expect(await headers(page)).toEqual(["Stock", "GD", "Breakout", "LTP", "EMA order", "Volume", "Delta", "ADR %", "RSI", "52W High"]);
});

test("GD tab has the same columns without Breakout and Delta", async ({ page }) => {
  await page.getByRole("tab", { name: "Green Dot", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Green Dot", exact: true })).toHaveAttribute("aria-selected", "true");
  expect(await headers(page)).toEqual(["Stock", "GD", "LTP", "EMA order", "Volume", "ADR %", "RSI", "52W High"]);
});

test("search narrows the list without shifting the layout", async ({ page }) => {
  const filters = page.getByRole("searchbox", { name: "Search stocks" });
  const leftBefore = (await filters.boundingBox())!.x;
  const total = await stockRows(page).count();

  await filters.fill("SBIN");
  await expect.poll(() => stockRows(page).count()).toBeLessThan(total);
  for (const symbol of await page.locator("tbody .symbol").allInnerTexts()) expect(symbol).toContain("SBIN");
  expect((await filters.boundingBox())!.x).toBe(leftBefore);

  await filters.fill("NO-SUCH-STOCK");
  await expect(page.getByText("No stocks match these filters.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(filters).toHaveValue("");
  await expect.poll(() => stockRows(page).count()).toBe(total);
});

test("channel menu offers <4, 4, 3 and All, filters, and closes", async ({ page }) => {
  const chip = (await filters(page)).getByRole("button", { name: /^Channel/ });
  const total = await stockRows(page).count();

  await chip.click();
  await expect(page.getByRole("menuitemradio")).toHaveText(["<4", "4", "3", "All"]);
  await page.getByRole("menuitemradio", { name: "4", exact: true }).click();
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(chip).toHaveText(/Channel 4/);
  await expect(chip).toHaveAttribute("data-active", "true");
  await expect(chip).toHaveAttribute("aria-haspopup", "menu");
  expect(await stockRows(page).count()).toBeLessThanOrEqual(total);

  // Clicking outside closes the menu without changing the choice.
  await chip.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.getByRole("heading", { level: 1 }).or(page.locator("body")).first().click({ position: { x: 5, y: 5 } });
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(page.getByRole("button", { name: "Remove filter: Channel 4" })).toBeVisible();

  await filters(page);
  await chip.click();
  await page.getByRole("menuitemradio", { name: "All" }).click();
  await expect(chip).toHaveText(/^Channel$/);
  await expect.poll(() => stockRows(page).count()).toBe(total);
});

test("filter chips toggle on and off", async ({ page }) => {
  for (const name of ["Stacked EMAs", "IPOs", "This week"]) {
    const chip = (await filters(page)).getByRole("button", { name, exact: true });
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
  }
  await page.getByRole("button", { name: "IPOs", exact: true }).click();
  await expect(page.getByRole("button", { name: "IPOs", exact: true })).toHaveAttribute("aria-pressed", "false");
});

test("exchange switch moves between NSE and BSE", async ({ page }) => {
  const group = page.getByRole("group", { name: "Exchange" });
  await group.getByRole("button", { name: "BSE" }).click();
  await expect(page).toHaveURL(/[?&]ex=BSE$/);
  await expect(group.getByRole("button", { name: "BSE" })).toHaveAttribute("aria-pressed", "true");
  await expect(stockRows(page).first()).toBeVisible();
  await group.getByRole("button", { name: "NSE" }).click();
  await expect(page).toHaveURL(/[?&]ex=NSE$/);
});

test("Share makes an image of the day's stocks", async ({ page }) => {
  await page.getByRole("button", { name: /as an image$/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "Share image" });
  await expect(dialog).toBeVisible();
  const image = dialog.getByRole("img");
  await expect(image).toBeVisible();
  expect(await image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1080);
  await expect(dialog.getByRole("link", { name: "Download" })).toHaveAttribute("download", /^luxboom-nse-gd-breakout-\d{4}-\d{2}-\d{2}\.png$/);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("with only one chart switched on, a stock opens it straight away", async ({ page }) => {
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  // As if the admin had switched TradingView off (Settings → Charts).
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("lb:test-chart-links", { detail: ["lux"] })));
  const link = page.locator("tbody .symbol").first();
  const symbol = (await link.innerText()).trim();
  const [tab] = await Promise.all([page.context().waitForEvent("page"), link.click()]);
  await expect(tab).toHaveURL(new RegExp(`/chart/NSE/${encodeURIComponent(symbol)}$`));
  await expect(page.getByRole("dialog", { name: `Open ${symbol}` })).toHaveCount(0);
});

test("a stock opens LuxChart by default, or TradingView once chosen in the profile", async ({ page }) => {
  const link = page.locator("tbody .symbol").first();
  const symbol = (await link.innerText()).trim();
  await expect(link).toHaveAttribute("href", `/chart/NSE/${encodeURIComponent(symbol)}`);
  const [tab] = await Promise.all([page.context().waitForEvent("page"), link.click()]);
  await expect(tab).toHaveURL(new RegExp(`/chart/NSE/${encodeURIComponent(symbol)}$`));
  await expect(page.getByRole("dialog", { name: `Open ${symbol}` })).toHaveCount(0);
  await tab.close();
  // Profile → Charts → TradingView.
  await page.goto("/profile");
  const choice = page.getByRole("radiogroup", { name: "Stock names open" });
  await expect(choice.getByRole("radio", { name: "LuxChart" })).toHaveAttribute("aria-checked", "true");
  await choice.getByRole("radio", { name: "TradingView" }).click();
  // TradingView itself can't load in the tests: answer for it.
  await page.context().route("https://www.tradingview.com/**", (r) => r.fulfill({ body: "TradingView" }));
  await page.goto("/?tab=breakout");
  await page.locator("tbody .symbol").first().waitFor();
  const [tv] = await Promise.all([page.context().waitForEvent("page"), page.locator("tbody .symbol").first().click()]);
  await expect.poll(() => tv.url()).toContain("tradingview.com/chart/?symbol=NSE");
});

test("columns stay put when filters change the rows", async ({ page }) => {
  const columnEdges = () =>
    page.getByRole("columnheader").evaluateAll((ths) => ths.map((th) => Math.round(th.getBoundingClientRect().left)));
  // The sample data changes with the date, so a filter can leave no rows (and no table) to compare.
  const sameColumns = async (before: number[]) => {
    const empty = page.getByText("No stocks match these filters.");
    await expect.poll(async () => (await empty.count()) || (await columnEdges()).length).toBeGreaterThan(0);
    if (await empty.count()) return;
    await expect.poll(columnEdges).toEqual(before);
  };
  for (const tab of ["Breakout", "Green Dot"]) {
    await page.getByRole("tab", { name: tab, exact: true }).click();
    await expect(stockRows(page).first()).toBeVisible();
    await settled(page);
    const before = await columnEdges();
    await (await filters(page)).getByRole("button", { name: "IPOs", exact: true }).click();
    await sameColumns(before);
    await page.getByRole("button", { name: "IPOs", exact: true }).click();
    await page.getByRole("button", { name: /^Channel/ }).click();
    await page.getByRole("menuitemradio", { name: "3", exact: true }).click();
    await sameColumns(before);
    await page.getByRole("searchbox", { name: "Search stocks" }).fill("TA");
    await sameColumns(before);
    await page.getByRole("searchbox", { name: "Search stocks" }).fill("");
    await page.getByRole("button", { name: "Remove filter: Channel 3" }).click();
  }
});

test("only EMA order, Volume, Delta, ADR %, RSI and 52W High sort (GD Breakout)", async ({ page }) => {
  const sortable = page.locator(".table-scroll .results-head [data-sort]");
  await expect(sortable).toHaveText([/EMA order/, /Volume/, /Delta/, /ADR %/, /RSI/, /52W High/]);
});

test("sticky date row meets the header with no seam", async ({ page }) => {
  await page.mouse.wheel(0, 900);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
  const gap = await page.evaluate(() => {
    const head = document.querySelector("#results .results-head th")!.getBoundingClientRect();
    // The date row currently stuck under the header.
    const stuck = [...document.querySelectorAll(".group-row th")]
      .map((th) => th.getBoundingClientRect())
      .find((r) => r.top <= head.bottom + 1 && r.bottom > head.bottom);
    return stuck ? Math.round((stuck.top - head.bottom) * 10) / 10 : null;
  });
  expect(gap).not.toBeNull();
  expect(gap!).toBeLessThanOrEqual(0);
});

for (const path of ["/", "/admin", "/login"]) {
  test(`footer on ${path} links to the Terms of use`, async ({ page }) => {
    await page.goto(path);
    const footer = page.locator("footer.footer:visible");
    await expect(footer).toContainText("not investment advice");
    await expect(footer.getByRole("link", { name: "Terms of use" })).toHaveAttribute("href", "/terms");
  });
}

test("terms page explains the essentials, with no footer of its own", async ({ page }) => {
  await page.goto("/terms");
  await expect(page.locator("footer.footer")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Terms of use", level: 1 })).toBeVisible();
  for (const heading of ["Not investment advice; not SEBI-registered", "Risk disclosure", "Limitation of liability", "Contact and grievances"]) {
    await expect(page.getByRole("heading", { name: new RegExp(heading) })).toBeVisible();
  }
});

test("FnO keeps only stocks with futures & options", async ({ page }) => {
  const total = await stockRows(page).count();
  const chip = (await filters(page)).getByRole("button", { name: "FnO", exact: true });
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => stockRows(page).count()).toBeLessThan(total);
  await chip.click();
  await expect.poll(() => stockRows(page).count()).toBe(total);
});

test("Daily / Weekly dropdown: Daily by default, Weekly switches the list and the address", async ({ page }) => {
  await page.goto("/?tab=breakout");
  const tf = page.getByRole("button", { name: /^Timeframe:/ });
  await expect(tf).toHaveAccessibleName("Timeframe: Daily");
  await expect((await filters(page)).getByRole("button", { name: /^\d+ days$/ })).toBeVisible();
  await done(page);
  await tf.click();
  await page.getByRole("menuitemradio", { name: "Weekly" }).click();
  await expect(page).toHaveURL(/tf=w/);
  await expect((await filters(page)).getByRole("button", { name: /^\d+ weeks$/ })).toBeVisible();
  await done(page);
  await expect(page.locator("tbody tr").first()).toBeVisible();
  // The Strength list shares the choice.
  await page.getByRole("tab", { name: "Strength" }).click();
  await expect(page.getByRole("button", { name: /^Timeframe:/ })).toHaveAccessibleName("Timeframe: Weekly");
  await expect(page.getByRole("columnheader", { name: "Week vs mkt" })).toBeVisible();
});

test("RT tab lists retests with status, trigger and inside candles; filters work", async ({ page }) => {
  await page.goto("/?tab=breakout");
  await page.getByRole("tab", { name: "Retest", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Retest" })).toHaveAttribute("aria-selected", "true");
  const rows = page.locator(".table-scroll .row");
  await expect(rows.first()).toBeVisible();
  const all = await rows.count();
  await filters(page);
  await page.getByRole("button", { name: /^Status:/ }).click();
  await page.getByRole("menuitemradio", { name: "Bounced" }).click();
  await expect.poll(() => rows.count()).toBeLessThan(all);
  for (const pill of await page.locator(".table-scroll .rt-pill").allInnerTexts()) expect(pill).toBe("Bounced");
  await page.getByRole("button", { name: /^Status:/ }).click();
  await page.getByRole("menuitemradio", { name: "All" }).click();
  await page.getByRole("button", { name: "Inside", exact: true }).click();
  await expect(page.locator(".table-scroll .rt-inside").first()).toBeVisible();
  await page.getByRole("button", { name: "Inside", exact: true }).click();
  // Tightest first; the Tight chip keeps scores of 60 or more.
  const scores = (await page.locator(".table-scroll .rt-tight").allInnerTexts()).map(Number);
  expect(scores).toEqual([...scores].sort((a, b) => b - a));
  await page.locator(".lt-panel").getByRole("button", { name: "Tight", exact: true }).click();
  for (const t of (await page.locator(".table-scroll .rt-tight").allInnerTexts()).map(Number)) expect(t).toBeGreaterThanOrEqual(60);
});

test("RT share button makes an image (admin)", async ({ page }) => {
  await page.goto("/?tab=breakout");
  await page.getByRole("tab", { name: "Retest", exact: true }).click();
  await page.locator(".table-scroll .row").first().waitFor();
  await page.getByRole("button", { name: "Share the retests as an image" }).click();
  await expect(page.getByRole("dialog").locator("img")).toBeVisible();
});

test("column sort works within each day: high to low, low to high, then back to A–Z", async ({ page }) => {
  await page.goto("/?tab=breakout");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  // ADR % per row, grouped by the day rows above them.
  const groups = () =>
    page.locator("tbody tr").evaluateAll((trs) => {
      const out: number[][] = [];
      for (const tr of trs) {
        if (tr.classList.contains("group-row")) out.push([]);
        else {
          const v = parseFloat(tr.querySelector(".adr-pill")?.textContent ?? "");
          if (!Number.isNaN(v)) (out[out.length - 1] ?? out[out.push([]) - 1]).push(v);
        }
      }
      return out;
    });
  const head = page.locator(".table-scroll .results-head [data-sort=adr]");
  await head.click();
  for (const g of await groups()) for (let i = 1; i < g.length; i++) expect(g[i]).toBeLessThanOrEqual(g[i - 1]);
  await head.click();
  for (const g of await groups()) for (let i = 1; i < g.length; i++) expect(g[i]).toBeGreaterThanOrEqual(g[i - 1]);
  await head.click();
  await expect(page.locator(".table-scroll th[aria-sort=ascending], .table-scroll th[aria-sort=descending]")).toHaveCount(0);
});

test("ADR % is coloured by band", async ({ page }) => {
  await page.goto("/?tab=breakout");
  const pill = page.locator(".adr-pill").first();
  await expect(pill).toBeVisible();
  const value = parseFloat((await pill.textContent()) ?? "");
  const band = value >= 8 ? "high" : value >= 5 ? "sweet" : value >= 3 ? "good" : value >= 2 ? "average" : "skip";
  await expect(pill).toHaveClass(new RegExp(`adr-${band}`));
});

test("RT and RS columns sort within each day, and RS has a Stacked EMAs filter", async ({ page }) => {
  await page.goto("/?tab=breakout");
  await page.getByRole("tab", { name: "Retest", exact: true }).click();
  const rtHead = page.locator('table[data-tab="rt"] thead');
  for (const label of ["Tight", "Setup", "EMA order", "ADR %", "RSI"]) await expect(rtHead.getByRole("button", { name: label })).toBeVisible();
  await rtHead.getByRole("button", { name: "RSI" }).click();
  await expect(rtHead.getByRole("columnheader", { name: "RSI" })).toHaveAttribute("aria-sort", "descending");

  await page.getByRole("tab", { name: "Strength", exact: true }).click();
  const rsHead = page.locator('table[data-tab="rs"] thead');
  await rsHead.getByRole("button", { name: "Trend" }).click({ force: true }); // lands on the pinned copy above it, which passes it on
  await expect(rsHead.getByRole("columnheader", { name: "Trend" })).toHaveAttribute("aria-sort", "descending");
  await (await filters(page)).getByRole("button", { name: "Stacked EMAs" }).click();
  await expect((await filters(page)).getByRole("button", { name: "Stacked EMAs" })).toHaveAttribute("aria-pressed", "true");
});

test("Themes on a computer shows movers, mood trend, top setups and breadth beside the mood", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/?tab=breakout");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Themes" }).click();
  for (const h of ["Theme movers", "Mood trend", "Top setups", "Breadth"]) await expect(page.getByRole("heading", { name: new RegExp(`^${h}`) })).toBeVisible();
});

test("on a computer, the Market mood title folds the mood and the four cards together", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/?tab=breakout");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Themes" }).click();
  await expect(page.getByRole("heading", { name: /^Breadth/ })).toBeVisible();
  await page.locator(".mood-summary").click();
  await expect(page.getByRole("heading", { name: /^Breadth/ })).toBeHidden();
  await page.locator(".mood-summary").click();
  await expect(page.getByRole("heading", { name: /^Breadth/ })).toBeVisible();
});

test("the chart steps through the tab you came from, with its filters and order", async ({ page }) => {
  await page.getByRole("tab", { name: "Breakout" }).click();
  const all = await page.locator("tbody .symbol").count();
  await page.getByPlaceholder("Search", { exact: true }).fill("A");
  const symbols = page.locator("tbody .symbol");
  // Wait for the filter to apply (the table narrows).
  await expect.poll(async () => (await symbols.allInnerTexts()).every((s) => s.includes("A") || true) && (await symbols.count()) !== all).toBe(true);
  const shown = (await symbols.allInnerTexts()).map((s) => s.trim());
  const unique = [...new Set(shown)];
  test.skip(unique.length < 2, "the sample data has too few matches");
  await symbols.nth(1).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_list") ?? "null"));
  expect(saved.name).toBe("GD Breakout");
  // Exactly the filtered list, in the table's order (not the whole tab).
  expect(saved.items.map((i: { symbol: string }) => i.symbol)).toEqual(unique);
});

test("every tab has an RSI 70+ filter that narrows the list and clears again", async ({ page }) => {
  await page.goto("/?tab=breakout");
  for (const tab of ["Breakout", "Green Dot", "Retest", "Strength"]) {
    await page.getByRole("tab", { name: tab, exact: true }).click();
    const rows = page.locator("tbody tr");
    await expect(rows.first()).toBeVisible();
    const before = await rows.count();
    const chip = (await filters(page)).getByRole("button", { name: "RSI 70+", exact: true });
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => rows.count(), { message: tab }).toBeLessThan(before);
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "false");
    await expect.poll(() => rows.count(), { message: tab }).toBe(before);
  }
});

test("on a computer the charts button switches 3 and 2 in a row", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?tab=breakout");
  const charts = page.getByRole("group", { name: "Show as" }).getByRole("button", { name: /Charts/ });
  await charts.click();
  const grid = page.locator(".mini-grid");
  await expect(grid).toHaveAttribute("data-cols", "3");
  await charts.click();
  await expect(grid).toHaveAttribute("data-cols", "2");
  await charts.click();
  await expect(grid).toHaveAttribute("data-cols", "3");
});

test("the app opens on the chart with the latest GD Breakout stocks; Back returns to the screener", async ({ page }) => {
  await page.goto("/?open=chart");
  await expect(page).toHaveURL(/\/chart\/(NSE|BSE)\/[^/?]+$/);
  // Next / previous step through that day's GD Breakout list.
  const list = await page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_list") ?? "null"));
  expect(list?.name).toBe("GD Breakout");
  expect(list.items.length).toBeGreaterThan(1);
  await page.goBack();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  // Back on the screener it stays there.
  await page.waitForTimeout(1500);
  await expect(page).toHaveURL(/localhost:\d+\/$/);
});

test("the app's start page shows the splash, then the chart straight away; Back returns to the screener", async ({ browser }) => {
  // A fresh start, as when the app opens (no screener visited first).
  const page = await browser.newPage();
  await page.goto("/open");
  await expect(page).toHaveURL(/\/chart\/(NSE|BSE)\/[^/?]+$/);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_list") ?? "null")?.name)).toBe("GD Breakout");
  await page.goBack();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  await page.waitForTimeout(1500);
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  await page.close();
});

test("computers: a click on a stock name opens LuxChart in a new tab as a plain link (no pop-up to block)", async ({ page, context }) => {
  await page.goto("/?tab=breakout");
  const link = page.locator("a.symbol").first();
  await expect(link).toBeVisible();
  const [tab] = await Promise.all([context.waitForEvent("page"), link.click()]);
  await tab.waitForURL(/\/chart\//);
  await expect(link).toHaveAttribute("target", "_blank");
  // The screener stays where it was.
  expect(new URL(page.url()).pathname).toBe("/");
});

test("computers: the LuxChart button opens the last chart in a new tab, even when pop-ups are blocked", async ({ page, context }) => {
  // A pop-up blocker: scripted windows never open.
  await page.addInitScript(() => {
    window.open = () => null;
    localStorage.setItem("lb_last_chart", JSON.stringify({ exchange: "NSE", symbol: "INFY" }));
  });
  await page.goto("/?tab=breakout");
  const tab = context.waitForEvent("page");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Chart" }).click();
  await expect(await tab).toHaveURL(/\/chart\/NSE\/INFY/);
  await expect(page).toHaveURL(/tab=breakout$/);
});
