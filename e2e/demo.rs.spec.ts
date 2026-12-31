import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { allColumns, done, filters as openFilters } from "./lists";

// Demo build: the RS tab filters the sample LuxRS readings.

const rows = (page: import("@playwright/test").Page) => page.locator("#rs-results tbody tr.row");

test("RS tab opens with RS line new high on and results grouped by session", async ({ page }) => {
  await allColumns(page);
  await page.goto("/?tab=breakout");
  await page.getByRole("tab", { name: "Strength" }).click();
  await expect(page).toHaveURL(/tab=rs/);
  const flag = (await openFilters(page)).getByRole("button", { name: / – RS line new high$/ });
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

  await (await openFilters(page)).getByRole("button", { name: /^TS – Trend Score$/ }).click();
  await page.getByRole("menuitemradio", { name: "20 and above" }).click();
  await expect(page.getByRole("button", { name: /^TS .*20.* – Trend Score$/ })).toBeVisible();
  await expect.poll(() => rows(page).count()).toBeLessThanOrEqual(before);
  const scores = await rows(page).evaluateAll((trs) => trs.map((tr) => Number((tr.querySelectorAll("td")[3]?.textContent ?? "").replace(/[^0-9.\-−]/g, "").replace("−", "-"))));
  expect(scores.every((s) => s >= 20)).toBe(true);

  await page.getByRole("button", { name: / – RS line new high$/ }).click();
  await page.getByRole("button", { name: / – Bullish background$/ }).click();
  await expect(rows(page).first()).toBeVisible();

  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await openFilters(page);
  await expect(page.getByRole("button", { name: / – RS line new high$/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: /^TS – Trend Score$/ })).toBeVisible();
});

test("a filter set with no matches says so and offers Reset", async ({ page }) => {
  await page.goto("/?tab=rs");
  await (await openFilters(page)).getByRole("button", { name: / – RS new high before price$/ }).click();
  for (const name of ["Crossed above 0", "Crossed above 60"]) {
    await page.getByRole("button", { name: / – Trend Score$/ }).click();
    await page.getByRole("menuitemcheckbox", { name, exact: true }).click();
  }
  await expect(page.getByRole("button", { name: "TS ↑0 ↑60 – Trend Score" })).toBeVisible();
  await page.getByRole("button", { name: /^MS – Momentum Score$/ }).click();
  await page.getByRole("menuitemradio", { name: "0 to 20" }).click();
  await expect(page.getByText("No stocks match these filters.")).toBeVisible();
  await done(page);
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(rows(page).first()).toBeVisible();
});

test("RS rows link to the in-app chart and the tab is reachable by arrow keys", async ({ page }) => {
  await page.goto("/?tab=rs");
  await expect(rows(page).first().locator("a.symbol")).toHaveAttribute("href", /^\/chart\/NSE\/[^/?]+$/);
  await page.goto("/?tab=breakout");
  // GD Breakout → RT → RS.
  await page.getByRole("tab", { name: "Breakout" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Retest" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Strength" })).toHaveAttribute("aria-selected", "true");
});

test("RS FnO chip narrows the results to F&O stocks", async ({ page }) => {
  await page.goto("/?tab=rs");
  const chip = (await openFilters(page)).getByRole("button", { name: "FnO stocks only" });
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Reset" })).toBeVisible();
});

test("the filters stay on one line in the grid view, with a cross picked in the TS menu; Any clears it", async ({ page }) => {
  await page.goto("/?tab=rs");
  const group = page.getByRole("group", { name: "RS filters" });
  await (await openFilters(page)).getByRole("button", { name: /^TS – Trend Score$/ }).click();
  await page.getByRole("menuitemcheckbox", { name: "Crossed above 60" }).click();
  await done(page);
  await group.getByRole("button", { name: /^Charts, / }).click();
  await expect(group.getByRole("button", { name: "Reset" })).toBeVisible();
  expect((await group.boundingBox())!.height).toBeLessThan(50);

  await (await openFilters(page)).getByRole("button", { name: "TS ↑60 – Trend Score" }).click();
  await page.getByRole("menuitemradio", { name: "Any" }).click();
  await expect(page.getByRole("button", { name: /^TS – Trend Score$/ })).toBeVisible();
  await expect(group.getByRole("button", { name: "Reset" })).toHaveCount(0);
});

test("RS Rating columns sort, and the rating menu filters by period", async ({ page }) => {
  await allColumns(page);
  await page.goto("/?tab=rs");
  await expect(rows(page).first()).toBeVisible();
  const head = page.locator("#rs-results thead");
  // The extra columns stay out of the way until asked for.
  await expect(head.getByRole("button", { name: "1M", exact: true })).toHaveCount(0);
  await (await openFilters(page)).getByRole("button", { name: "Rating – RS Rating" }).click();
  await page.getByRole("checkbox", { name: "Show as columns" }).check();
  for (const name of ["1M", "3M", "6M", "9M", "Days"]) await expect(head.getByRole("button", { name, exact: true })).toBeAttached();
  const menu = page.getByRole("dialog", { name: "RS Rating" });
  await menu.getByRole("group", { name: "RS Rating, 1 month" }).getByRole("button", { name: "70" }).click();
  await menu.getByRole("group", { name: /^RS days/ }).getByRole("button", { name: "60%" }).click();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Rating · 2 – RS Rating: 1M 70+, Days 60%+" })).toBeVisible();
  await done(page);
  // Scrolled sideways, the stock and its heading stay on the left together, the numbers under their own headings.
  await page.locator(".table-scroll").evaluate((el) => (el.scrollLeft = 250));
  await expect
    .poll(() =>
      page.evaluate(() => {
        const left = (s: string) => Math.round(document.querySelector(s)!.getBoundingClientRect().left);
        const top = (s: string) => Math.round(document.querySelector(s)!.getBoundingClientRect().top);
        const [stock, m1] = [".pinned-head th:nth-child(2)", ".pinned-head th:nth-child(8)"];
        return Math.abs(left(stock) - left("tr.row td.c-stock")) + Math.abs(left(m1) - left("tr.row td:nth-child(8)")) + Math.abs(top(stock) - top(m1));
      }),
    )
    .toBeLessThanOrEqual(3);
  await expect(rows(page).first()).toBeVisible();
  const cells = await rows(page).evaluateAll((trs) => trs.map((tr) => [6, 10].map((i) => Number((tr.querySelectorAll("td")[i].textContent ?? "").replace("%", "")))));
  expect(cells.every(([m1, days]) => m1 >= 70 && days >= 60)).toBe(true);
  await head.getByRole("button", { name: "1M", exact: true }).click({ force: true }); // lands on the pinned copy above it, which passes it on
  await expect(page.locator(".table-scroll th[aria-sort=descending]")).toHaveText("1M");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect((await openFilters(page)).getByRole("button", { name: "Rating – RS Rating" })).toBeVisible();
});

test("Scan tab: In many scans lists stocks in two or more, and each scan opens from its name", async ({ page }) => {
  await page.goto("/?tab=scan");
  const pick = page.getByRole("group", { name: "Scans" });
  await expect(pick.getByRole("button", { name: "Sample scan A" })).toHaveAttribute("aria-pressed", "true");
  await pick.getByRole("button", { name: "In many scans" }).click();
  const list = page.locator(".scr-table tbody tr");
  await expect(list.first()).toBeVisible();
  const counts = () => list.evaluateAll((trs) => trs.map((tr) => tr.querySelectorAll(".scan-in button").length));
  expect((await counts()).every((n) => n >= 2)).toBe(true);
  await openFilters(page);
  await page.getByRole("button", { name: "3+ scans", exact: true }).click();
  await expect.poll(async () => (await counts()).every((n) => n >= 3)).toBe(true);
  await page.getByRole("button", { name: "3+ scans", exact: true }).click();
  await done(page);
  await list.first().getByRole("button", { name: "Open Sample scan B" }).or(list.first().locator(".scan-in button").last()).first().click();
  await expect(page.locator(".scan-in")).toHaveCount(0);
});

test("LuxRS / DVRS: DVRS opens on stocks whose background just started, with its own conditions and the shared filters", async ({ page }) => {
  await page.goto("/?tab=rs");
  await expect(rows(page).first()).toBeVisible();
  const filters = page.locator(".lt-strip");
  const chip = page.getByRole("group", { name: "RS filters" }).getByRole("button", { name: /^RS indicator/ });
  const pick = async (name: string) => {
    await chip.click();
    await page.getByRole("menuitemradio", { name, exact: true }).click();
  };
  const started = filters.getByRole("button", { name: / – Bullish background started$/ });
  const bg = filters.getByRole("button", { name: / – Bullish background$/ });
  const oneLine = async () => expect((await page.locator(".rs-filters").boundingBox())!.height).toBeLessThan(80);
  await expect(chip).toHaveText("LuxRS");
  await oneLine();
  await pick("DVRS");
  await expect(chip).toHaveText("DVRS");
  await openFilters(page);
  await expect(started).toHaveAttribute("aria-pressed", "true");
  await done(page);
  await expect(rows(page).first()).toBeVisible();
  await oneLine();
  const zones = await rows(page).evaluateAll((trs) => trs.map((tr) => tr.querySelector(".rs-bg")?.textContent?.trim()));
  expect(zones.every((z) => z === "Started")).toBe(true);
  // A shared filter, and its own choices kept through a reload while LuxRS keeps its own.
  await openFilters(page);
  await started.click();
  await bg.click();
  await filters.getByRole("button", { name: "FnO stocks only" }).click();
  await page.reload();
  await expect(chip).toHaveText("DVRS");
  await openFilters(page);
  await expect(bg).toHaveAttribute("aria-pressed", "true");
  await expect(started).toHaveAttribute("aria-pressed", "false");
  await done(page);
  await pick("LuxRS");
  await openFilters(page);
  await expect(filters.getByRole("button", { name: / – RS line new high$/ })).toHaveAttribute("aria-pressed", "true");
  await expect(filters.getByRole("button", { name: /^Avg ↑/ })).toHaveCount(0);
  await expect(filters.getByRole("button", { name: "FnO stocks only" })).toHaveAttribute("aria-pressed", "true");
});

test("Scan tab: the pattern scans show their own columns, newest first, 3 weeks tight the nearest to its high, and Double bottom its results", async ({ page }) => {
  await page.goto("/?tab=scan");
  const pick = page.getByRole("group", { name: "Scans" });
  const table = page.locator(".scr-table");
  const column = (n: number) => table.locator(`tbody tr td:nth-child(${n})`).allTextContents();
  for (const [name, heads] of [
    ["Upside reversal", ["Day", "Under previous low", "Close in day's range", "Volume vs average"]],
    ["Oops reversal", ["Day", "Under previous low", "Close in day's range", "Volume vs average"]],
    ["10/20/50 reclaim", ["Day", "Close in day's range", "Volume vs average"]],
  ] as const) {
    await pick.getByRole("button", { name }).click();
    await expect(table.locator("th").nth(3)).toHaveText("Day");
    await expect(table.locator("th")).toHaveCount(3 + heads.length);
    expect((await table.locator("th").allTextContents()).slice(3)).toEqual(heads);
    const days = (await column(4)).map((d) => (d === "Today" ? 0 : parseInt(d)));
    expect(days).toEqual([...days].sort((a, b) => a - b));
  }
  await pick.getByRole("button", { name: "3 weeks tight" }).click();
  await expect(table.getByRole("columnheader", { name: "3-week high" })).toBeAttached();
  const near = (await column(5)).map((v) => parseFloat(v));
  expect(near.length).toBeGreaterThan(2);
  expect(near).toEqual([...near].sort((a, b) => a - b));
  await pick.getByRole("button", { name: "Tight leaders" }).click();
  await expect(table.getByRole("columnheader", { name: "Daily swing now" })).toBeAttached();
  expect((await table.locator("th").allTextContents()).slice(3)).toEqual(["Daily swing now", "Usual swing", "Of usual", "From 52W high"]);
  const width = (await column(6)).map((v) => parseFloat(v));
  expect(width.length).toBeGreaterThan(2);
  expect(width).toEqual([...width].sort((a, b) => a - b));
  await pick.getByRole("button", { name: "Double bottom" }).click();
  await expect(table.getByRole("columnheader", { name: "Result since" })).toBeAttached();
  expect((await table.locator("th").allTextContents()).slice(3)).toEqual(["Broke out", "Market", "Buy point", "Strength", "Momentum", "Result since", "Now"]);
  await expect(page.getByText("Best setups are breakouts in a rising market")).toBeVisible();
  const broke = (await column(4)).map((d) => (d === "Today" ? 0 : parseInt(d)));
  expect(broke).toEqual([...broke].sort((a, b) => a - b));
  await expect(table.getByRole("cell", { name: "Buy at next open" })).toBeAttached();
  const best = page.getByRole("button", { name: "Best setups" });
  await best.click();
  await expect(best).toHaveAttribute("aria-pressed", "true");
  await expect(table.locator("tbody tr")).toHaveCount(2);
  expect(new Set(await column(5))).toEqual(new Set(["Rising"]));
  await best.click();
  await expect(table.locator("tbody tr")).toHaveCount(5);
  await pick.getByRole("button", { name: "Monthly momentum" }).click();
  await expect(table.getByRole("columnheader", { name: "Picked" })).toBeAttached();
  expect((await table.locator("th").allTextContents()).slice(3)).toEqual(["Do", "Place", "Picked", "Result since"]);
  expect(await column(4)).toEqual(["New this month", "Hold", "Hold", "Hold", "Dropped this month"]);
});

test("stock lists on a computer: every name, star and theme is a target of at least 24px", async ({ page }) => {
  for (const tab of ["dot", "breakout", "rt", "rs"]) {
    await page.goto(`/?tab=${tab}`);
    await expect(page.locator("tbody .stock-theme-tag").first()).toBeVisible();
    const found = await new AxeBuilder({ page }).include("tbody").options({ runOnly: ["target-size"], rules: { "target-size": { enabled: true } } }).analyze();
    expect(found.violations.flatMap((v) => v.nodes.map((n) => n.target.join(" "))), tab).toEqual([]);
    // The star stays level with the name.
    const off = await page.locator("tbody .c-stock").evaluateAll((cells) =>
      Math.max(...cells.filter((c) => c.querySelector(".watch-star")).map((c) => {
        const name = document.createRange();
        name.selectNodeContents(c.querySelector(".symbol")!);
        const mid = (b: DOMRect) => b.top + b.height / 2;
        return Math.abs(mid(name.getBoundingClientRect()) - mid(c.querySelector(".watch-star svg")!.getBoundingClientRect()));
      })),
    );
    expect(off, tab).toBeLessThan(1);
  }
});

test("every page on a computer is as wide as its top bar, from the logo to the account picture", async ({ page }) => {
  await page.setViewportSize({ width: 1728, height: 963 });
  const edges = (sel: string) => page.locator(sel).first().evaluate((e) => [Math.round(e.getBoundingClientRect().left), Math.round(e.getBoundingClientRect().right)]);
  const widths = new Set<string>();
  for (const [url, content] of [["/", ".today"], ["/?tab=dot", ".table-frame"], ["/?tab=scan", ".signal-tabs"], ["/profile", ".profile-grid"], ["/model-book", ".admin-hint"]]) {
    await page.goto(url);
    await expect(page.locator(content).first()).toBeVisible();
    const [left] = await edges(".topbar a");
    const [, right] = await edges(".topbar .menu > summary");
    expect(await edges(content), url).toEqual([left, right]);
    widths.add(`${left}-${right}`);
  }
  expect([...widths]).toHaveLength(1);
});
