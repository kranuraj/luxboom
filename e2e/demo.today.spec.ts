import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Today (the start page) and the main menu, on a computer and on a phone.

const phone = (page: Page) => (page.viewportSize()?.width ?? 0) < 760;
const card = (page: Page, name: string | RegExp) => page.getByRole("region", { name });
const fresh = (page: Page) => card(page, /^New (today|on )/);
const menu = (page: Page, name: string) =>
  phone(page) ? page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name, exact: true }) : page.getByRole("navigation", { name: "Main" }).getByRole("link", { name, exact: true });
/** The list open under Stocks, whichever way this screen shows it. */
const openList = (page: Page, name: string) =>
  phone(page)
    ? expect(page.getByRole("group", { name: "Stock lists" }).getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true")
    : expect(page.getByRole("tab", { name, exact: true })).toHaveAttribute("aria-selected", "true");

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("lb_watchlists")) return;
    localStorage.setItem("lb_watchlists", JSON.stringify([{ id: "a", name: "Mine", items: ["HAL", "TITAN", "BEL", "CDSL", "INFY"].map((symbol) => ({ exchange: "NSE", symbol })) }]));
  });
  await page.goto("/");
  await expect(fresh(page)).toBeVisible();
});

test("the site opens on Today: health in a sentence, what is new, themes, the watch list and setups", async ({ page }) => {
  await expect(menu(page, "Today")).toHaveAttribute("aria-current", "page");
  const health = page.locator(".td-health");
  await expect(health).toContainText(/The market is\s*(Healthy|Mixed|Weak)/);
  await expect(health).toContainText(/\d+% of stocks are above their 50-day average/);
  await expect(health.getByRole("tablist")).toHaveCount(0);
  await health.locator("summary").click();
  for (const h of ["Five checks", "Breadth"]) await expect(health.getByRole("heading", { name: h })).toBeVisible();
  await expect(card(page, "Strongest themes").getByRole("listitem")).toHaveCount(4);
  await expect(card(page, "Strongest themes")).not.toContainText(/Fading|Lagging/);
  // Only the checks that pass are named, each with its tick.
  const good = Number((await health.locator(".td-ring-n strong").innerText()).trim());
  await expect(health.locator(".td-chip")).toHaveCount(good);
  await expect(card(page, "Your watch list").getByRole("listitem")).toHaveCount(4);
  await expect(card(page, "Best setups in strong themes").getByRole("link").first()).toHaveAttribute("href", /^\/chart\/NSE\//);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("each number opens its own list, and the breakout count is that list's latest day", async ({ page }) => {
  const count = Number(await fresh(page).getByRole("button", { name: /^Breakouts/ }).locator(".td-n").innerText());
  for (const [row, list] of [["Breakouts", "Breakout"], ["Green Dots", "Green Dot"], ["Retests", "Retest"], ["Strength highs", "Strength"]] as const) {
    await expect(fresh(page).getByRole("button", { name: new RegExp(`^${row}`) }).locator(".td-n")).toHaveText(/^\d+$/);
    await fresh(page).getByRole("button", { name: new RegExp(`^${row}`) }).click();
    await openList(page, list);
    await expect(page.locator("tbody .symbol").first()).toBeVisible();
    if (list === "Breakout") await expect(page.locator("tbody .group-count").first()).toHaveText(new RegExp(`^${count} stock`));
    await menu(page, "Today").click();
    await expect(fresh(page)).toBeVisible();
  }
});

test("Today counts daily signals even when the lists are on weekly", async ({ page }) => {
  const count = await fresh(page).getByRole("button", { name: /^Breakouts/ }).innerText();
  await page.goto("/?tf=w");
  await expect(fresh(page).getByRole("button", { name: /^Breakouts/ })).toHaveText(count.replace(/\n/g, ""), { useInnerText: false });
  await fresh(page).getByRole("button", { name: /^Breakouts/ }).click();
  await expect(page.getByRole("button", { name: /^Timeframe:/ })).toHaveAccessibleName("Timeframe: Daily");
});

test("a theme opens its stocks; All opens Themes, All setups its own page", async ({ page }) => {
  await card(page, "Strongest themes").getByRole("listitem").first().getByRole("button").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await card(page, "Strongest themes").getByRole("button", { name: /^Strongest themes: All/ }).click();
  await expect(page.getByRole("list", { name: /^Themes/ })).toBeVisible();
  await menu(page, "Today").click();
  await card(page, "Best setups in strong themes").getByRole("button", { name: /All/ }).click();
  await expect(page.getByRole("heading", { name: "Best setups in strong themes" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Best setups" }).getByRole("row").nth(1)).toBeVisible();
  await page.goBack();
  await expect(card(page, "Best setups in strong themes")).toBeVisible();
});

test("strongest themes are the Themes tab's own, in its order, with its 1-month return", async ({ page }) => {
  const rows = await card(page, "Strongest themes").getByRole("listitem").evaluateAll((l) => l.map((e) => [e.querySelector(".td-name")!.textContent, e.querySelector(".td-chg")!.textContent]));
  await card(page, "Strongest themes").getByRole("button", { name: /^Strongest themes: All/ }).click();
  await page.getByRole("group", { name: "Period" }).getByRole("button", { name: "1M" }).click();
  const tab = await page.locator(".theme-item").evaluateAll((l) => l.map((e) => [(e.querySelector(".theme-name-line")!.firstChild as Text).data, e.querySelector(".theme-ret")!.lastChild!.textContent, e.getAttribute("data-state")]));
  const rising = tab.filter((t) => t[2] === "leading" || t[2] === "emerging").slice(0, 4).map((t) => t.slice(0, 2));
  const plain = (all: (string | null)[][]) => all.map(([n, v]) => [n, Number((v ?? "").replace("−", "-").replace(/[+%]/g, "")).toFixed(1)]);
  expect(plain(rows)).toEqual(plain(rising));
});

test("phone: the market, what is new and the first strong theme fit the first screen; the watch list says how to start", async ({ page }) => {
  test.skip(!phone(page), "phone layout");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".notice button").first().click();
  const first = (await card(page, "Strongest themes").getByRole("listitem").first().boundingBox())!;
  const bar = (await page.locator(".pnav").boundingBox())!;
  expect(first.y + first.height).toBeLessThan(bar.y);
  await page.evaluate(() => localStorage.setItem("lb_watchlists", JSON.stringify([{ id: "a", name: "Mine", items: [] }])));
  await page.reload();
  await expect(card(page, "Your watch list")).toContainText("Add stocks to your watch list to see them here.");
});

test("the watch list shows today's signals first and opens in full", async ({ page }) => {
  await expect(card(page, "Your watch list").getByRole("listitem").first()).toContainText(/Breakout|Green Dot/);
  await card(page, "Your watch list").getByRole("button", { name: /Open/ }).click();
  await expect(page).toHaveURL(/tab=watch/);
  await expect(page.locator(".watch-row")).toHaveCount(5);
});

test("search finds any stock and opens its chart; Back returns to Today", async ({ page }) => {
  if (phone(page)) await page.locator(".topbar-end > .nav-search").click();
  else await page.getByRole("button", { name: "Search a stock" }).click();
  const box = page.getByRole("dialog", { name: "Search stocks" });
  await box.getByRole("textbox", { name: "Search stocks" }).or(box.getByRole("searchbox", { name: "Search stocks" })).fill("TCS");
  await expect(box.getByRole("option").first()).toContainText("TCS");
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);
  if (phone(page)) await page.locator(".topbar-end > .nav-search").click();
  else await page.getByRole("button", { name: "Search a stock" }).click();
  await page.keyboard.type("TCS");
  await box.getByRole("option").first().click();
  await expect(page).toHaveURL(/\/chart\/NSE\/TCS/);
  await page.goBack();
  await expect(fresh(page)).toBeVisible();
});

test("Stocks opens the list last open, and nothing from the old tabs is lost", async ({ page }) => {
  await menu(page, "Stocks").click();
  await openList(page, "Breakout");
  const lists = phone(page) ? page.getByRole("group", { name: "Stock lists" }).getByRole("button") : page.getByRole("tab");
  await expect(lists).toHaveText(["Green Dot", "Breakout", "Retest", "Strength", "Scans"]);
  await lists.nth(4).click();
  await expect(page).toHaveURL(/tab=scan/);
  await expect(page.getByRole("group", { name: "Scans" })).toBeVisible();
  await menu(page, "Themes").click();
  await expect(page.getByRole("list", { name: /^Themes/ })).toBeVisible();
  await menu(page, "Stocks").click();
  await openList(page, "Scans");
  // Reload and old links keep working.
  await page.reload();
  await openList(page, "Scans");
  await page.goto("/?tab=breakout");
  await openList(page, "Breakout");
});

test("computers: the menu is on the other pages too, as links back; Help is in the account menu", async ({ page }) => {
  test.skip(phone(page), "computer layout");
  await page.getByRole("tab", { name: "Strength" }).or(menu(page, "Stocks")).first().click();
  await page.getByRole("tab", { name: "Strength" }).click();
  await expect(page).toHaveURL(/tab=rs/);
  await page.goto("/admin");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Themes" })).toBeVisible();
  await nav.getByRole("link", { name: "Stocks" }).click();
  await openList(page, "Strength");
  await page.locator(".menu > summary").click();
  await expect(page.locator(".menu-panel").getByRole("link", { name: "Help" })).toBeVisible();
  await expect(page.locator(".menu-panel").getByRole("link", { name: "Model Book" })).toBeVisible();
});

test("the five lists and the bottom bar fit small phones", async ({ page }) => {
  test.skip(!phone(page), "phone layout");
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 740 });
    for (const url of ["/", "/?tab=breakout"]) {
      await page.goto(url);
      await expect(page.locator(".td-card, tbody .symbol").first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${url} at ${width}`).toBeLessThanOrEqual(0);
      const cut = await page.locator(".setup-seg-item, .pnav-label").evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map((e) => e.textContent));
      expect(cut, `cut off at ${width}`).toEqual([]);
    }
  }
});

test("a message at the top can be closed, and stays closed on every page", async ({ page }) => {
  const message = page.locator(".notice", { hasText: "Sample data" });
  await expect(message).toBeVisible();
  await message.getByRole("button", { name: "Close this message" }).click();
  await expect(message).toHaveCount(0);
  await menu(page, "Stocks").click();
  await page.reload();
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  await expect(message).toHaveCount(0);
});

test("gainers: six on Today, all of them on their own page, and Back returns to Today", async ({ page }) => {
  const box = card(page, /^(Today's gainers|Gainers on )/);
  await expect(box.getByRole("link")).toHaveCount(6);
  const first = (await box.locator(".td-name").first().innerText()).trim();
  await box.getByRole("button", { name: /Top \d+/ }).click();
  const list = page.getByRole("region", { name: "Top gainers" });
  const rows = list.locator("tbody tr");
  await expect(rows.first().locator(".gn-sym")).toHaveText(first);
  const all = await rows.count();
  expect(all).toBeGreaterThan(6);
  // Biggest first, nothing falling.
  const moves = (await list.locator("tbody .td-chg").allInnerTexts()).map((t) => parseFloat(t));
  expect(moves).toEqual([...moves].sort((a, b) => b - a));
  expect(moves.at(-1)).toBeGreaterThan(0);
  await list.getByRole("button", { name: "Near 52-week high" }).click();
  await expect.poll(() => rows.count()).toBeLessThan(all);
  await expect(list.locator(".gn-near")).toHaveCount(await rows.count());
  await expect(menu(page, "Today")).toHaveAttribute("aria-current", "page");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goBack();
  await expect(box).toBeVisible();
  // Opened from its own address: the arrow leads to Today too.
  await page.goto("/?tab=gainers");
  await list.getByRole("button", { name: "Today", exact: true }).click();
  await expect(box).toBeVisible();
  await page.getByRole("button", { name: "BSE", exact: true }).first().click();
  await expect(box).toHaveCount(0);
});

test("results and IPOs: the watch list's first, IPOs with their listing days, each opening the full list", async ({ page }) => {
  const results = card(page, "Results this week");
  await expect(results.getByRole("listitem").first()).toContainText("On your watch list");
  const ipos = card(page, "IPO listings");
  await expect(ipos.getByRole("listitem").first()).toContainText("Listing today");
  await expect(ipos).toContainText("Expected");
  await ipos.getByRole("button", { name: /All \d+/ }).click();
  const full = page.getByRole("region", { name: "Results and IPOs" });
  for (const h of ["IPOs", "Listing today", "Waiting to list", "Opening soon"]) await expect(full.getByRole("heading", { name: h, exact: true })).toBeVisible();
  await full.getByRole("button", { name: "Results", exact: true }).click();
  await expect(full.getByRole("link", { name: /RELIANCE/ })).toHaveAttribute("href", /^\/chart\/NSE\/RELIANCE/);
  await expect(menu(page, "Today")).toHaveAttribute("aria-current", "page");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goBack();
  await expect(results).toBeVisible();
});

test("an IPO's page: terms, bids, who is selling and three years of figures; Back leads to where it was opened", async ({ page }) => {
  const ipos = card(page, "IPO listings");
  await ipos.getByRole("button", { name: /Sample Foods/ }).click();
  const full = page.getByRole("region", { name: "Results and IPOs" });
  await expect(full.getByRole("heading", { name: "Sample Foods" })).toBeFocused();
  await expect(full).toContainText("₹14,740"); // 55 shares at 268
  await expect(full.getByRole("region", { name: "Demand score" })).toContainText("47 of 47 main-board IPOs");
  await expect(full.getByRole("region", { name: "Bids" })).toContainText("96.4×");
  const health = full.getByRole("region", { name: "Company health" });
  await expect(health).toContainText("8out of 10");
  await expect(health).toContainText("does not predict the price");
  await expect(full.getByRole("region", { name: "Where the money goes" })).toContainText("To holders selling ₹180 Cr");
  await expect(full.getByRole("region", { name: "Sales and profit" })).toContainText("28.5×"); // 268 / 9.42
  await expect(full.getByRole("link", { name: /Prospectus/ })).toHaveAttribute("href", "https://nsearchives.nseindia.com/content/ipo/RHP_SAMPLEFOOD.zip");
  await full.getByRole("button", { name: "Copy as image" }).click();
  const shared = page.getByRole("dialog", { name: "Share image" });
  await expect(shared.getByRole("img", { name: "The Sample Foods IPO report" })).toBeVisible();
  await expect(shared.getByRole("button", { name: "Copy image" })).toBeVisible();
  await shared.getByRole("button", { name: "Close" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const { violations } = await new AxeBuilder({ page }).include("#results").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
  await full.getByRole("button", { name: "Today", exact: true }).click();
  await expect(ipos).toBeVisible();
  // From the full list: Back returns to the list, and what is missing is said plainly.
  await ipos.getByRole("button", { name: /All \d+/ }).click();
  await full.getByRole("button", { name: /Sample Aerospace/ }).click();
  await expect(full).toContainText("once NSE has the prospectus");
  await expect(full.getByRole("region", { name: "Bids" })).toHaveCount(0);
  await full.getByRole("button", { name: "IPOs", exact: true }).click();
  await expect(full.getByRole("heading", { name: "Waiting to list" })).toBeVisible();
  await full.getByRole("button", { name: /Sample Cables/ }).click();
  await expect(full).toContainText("None of it reaches the company");
  if ((page.viewportSize()?.width ?? 1280) < 760) {
    await page.goBack();
    await expect(full.getByRole("heading", { name: "Waiting to list" })).toBeVisible();
  }
});

test("position size: shares for the risk set; capital stays on the device, and mistakes are named", async ({ page }) => {
  const box = card(page, "Position size");
  await box.getByLabel("Your capital").fill("500000");
  await box.getByLabel("Buy price").fill("250");
  await box.getByLabel("Stop loss").fill("240");
  await expect(box.getByRole("status")).toContainText("500 shares");
  await expect(box.getByRole("status")).toContainText("25% of your capital");
  await expect(box.getByRole("status")).toContainText("lose about ₹5,000");
  await box.getByLabel("Stop loss").fill("260");
  await expect(box.getByRole("status")).toContainText("below the buy price");
  await page.reload();
  await expect(box.getByLabel("Your capital")).toHaveValue("5,00,000");
});
