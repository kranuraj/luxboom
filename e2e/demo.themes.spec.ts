import { expect, test, type Page } from "@playwright/test";
import { filters } from "./lists";

// Demo build: the Themes tab with its sample readings (the same on every load).

const themeRows = (page: Page) => page.getByRole("list", { name: /^Themes/ }).getByRole("listitem");
const themeNames = async (page: Page) =>
  (await page.locator(".theme-list .theme-name").allInnerTexts()).map((t) => t.split("\n")[0].trim());

test.beforeEach(async ({ page }) => {
  await page.goto("/?tab=breakout");
  await expect(page.getByRole("tab", { name: "Breakout" })).toBeVisible();
});

test("Themes tab opens and lists themes with their readings", async ({ page }) => {
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Themes" }).click();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Themes" })).toHaveAttribute("aria-current", "page");
  await expect(themeRows(page).first()).toBeVisible();
  expect(await themeRows(page).count()).toBeGreaterThanOrEqual(15);
  await expect(page.getByRole("group", { name: "Period" }).getByRole("button", { name: "Today" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/^Nifty 50/)).toBeVisible();
  // The signal filters belong to the stock tabs only.
  await expect(page.getByRole("searchbox", { name: "Search stocks" })).toHaveCount(0);
  await expect(page).toHaveURL(/tab=themes/);
});

test("period chips change the returns shown", async ({ page }) => {
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Themes" }).click();
  const firstReturn = page.locator(".theme-list .theme-ret").first();
  const week = await firstReturn.innerText();
  await page.getByRole("group", { name: "Period" }).getByRole("button", { name: "3M" }).click();
  await expect(page.getByRole("group", { name: "Period" }).getByRole("button", { name: "3M" })).toHaveAttribute("aria-pressed", "true");
  await expect(firstReturn).not.toHaveText(week);
});

test("Rising and Move sorts reorder the themes", async ({ page }) => {
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Themes" }).click();
  await expect(themeRows(page).first()).toBeVisible();
  const strongest = await themeNames(page);
  await page.getByRole("button", { name: "Rising", exact: true }).click();
  await expect.poll(() => themeNames(page)).not.toEqual(strongest);
  await page.getByRole("button", { name: "Move", exact: true }).click();
  // Move: returns in descending order.
  const values = (await page.locator(".theme-list .theme-ret").allInnerTexts()).map((t) => Number(t.replace(/[^0-9.+−-]/g, "").replace("−", "-")));
  expect(values).toEqual([...values].sort((a, b) => b - a));
});

test("a theme opens to show its stocks with chart links", async ({ page }) => {
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Themes" }).click();
  const row = page.locator(".theme-row").first();
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  const panel = page.getByRole("region", { name: /stocks$/ }).first();
  const link = panel.getByRole("link").first();
  await expect(link).toHaveAttribute("href", /^\/chart\/NSE\/[^/?]+$/);
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "false");
});

test("?tab=themes opens the Themes tab directly", async ({ page }) => {
  await page.goto("/?tab=themes");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Themes" })).toHaveAttribute("aria-current", "page");
  await expect(themeRows(page).first()).toBeVisible();
});

test("arrow keys move through the stock lists and wrap round", async ({ page }) => {
  await page.goto("/?tab=rs");
  await page.getByRole("tab", { name: "Strength" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Scans" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Green Dot" })).toBeFocused();
  await expect(page.getByRole("tab", { name: "Green Dot" })).toHaveAttribute("aria-selected", "true");
});

test("states, Fit and Ignition are explained behind a Guide button", async ({ page }) => {
  await page.goto("/?tab=themes");
  const legend = page.getByRole("list", { name: "Theme states" });
  await expect(legend).toBeHidden();
  await page.getByText("Guide", { exact: true }).click();
  await expect(legend).toBeVisible();
  await expect(legend.getByText("Behind Nifty over the month, but gaining strength this week")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(legend).toBeHidden();
});

test("Fit shows how many stocks pass the LuxBoom checks, and sorts", async ({ page }) => {
  await page.goto("/?tab=themes");
  await expect(page.locator(".theme-fit").first()).toHaveText(/\d+\/\d+/);
  await page.getByRole("group", { name: "Sort by" }).getByRole("button", { name: "Fit" }).click();
  const shares = await page.locator(".theme-row").evaluateAll((rows) =>
    rows.map((r) => {
      const m = r.querySelector(".theme-fit-num")?.textContent?.match(/(\d+)\/(\d+)/);
      return m ? Number(m[1]) / Number(m[2]) : 0;
    }),
  );
  expect(shares).toEqual([...shares].sort((a, b) => b - a));
});

test("Ignition filter, badge and signal timeline", async ({ page }) => {
  await page.goto("/?tab=themes");
  const chip = page.getByRole("group", { name: "Filter" }).getByRole("button", { name: /Ignition/ });
  const count = Number(await chip.locator(".ignition-chip-count").textContent());
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  if (count === 0) {
    await expect(page.getByText("No theme has an Ignition right now.")).toBeVisible();
    return;
  }
  await expect(page.locator(".theme-row")).toHaveCount(count);
  await expect(page.locator(".theme-row .theme-tags .ignition-badge")).toHaveCount(count);
  await page.locator(".theme-row").first().click();
  const timeline = page.locator(".signal-timeline");
  await expect(timeline).toBeVisible();
  await expect(timeline.locator(".signal-bars li")).toHaveCount(20);
  await expect(page.locator(".stock-fit").first()).toBeVisible();
});

test("Timeline opens in a drawer with state bars, strength change, sorting and sharing", async ({ page }) => {
  await page.goto("/?tab=themes");
  await page.getByRole("button", { name: "Timeline" }).click();
  const drawer = page.getByRole("dialog", { name: "Theme timeline" });
  await expect(drawer).toBeVisible();
  const table = drawer.getByRole("table", { name: /Theme timeline, \d+ themes/ });
  await expect(table).toBeVisible();
  await expect(drawer.locator(".timeline-bar").first()).toBeVisible();
  // Rising: biggest strength gain first.
  const changes = await drawer.locator(".timeline-change").evaluateAll((els) =>
    els.map((e) => {
      const t = e.textContent ?? "";
      const n = Number(t.replace(/[^0-9]/g, "")) || 0;
      return t.includes("▼") ? -n : n;
    }),
  );
  expect(changes).toEqual([...changes].sort((a, b) => b - a));
  await drawer.getByRole("group", { name: "Show" }).getByRole("button", { name: "Leading & Emerging" }).click();
  await expect(drawer.getByRole("button", { name: /Share image/ })).toBeVisible();
  // Tapping a theme opens it in the list.
  const name = await drawer.locator(".timeline-name button").first().textContent();
  await drawer.locator(".timeline-name button").first().click();
  await expect(drawer).toBeHidden();
  await expect(page.locator(".theme-item[data-open='true'] .theme-name-line").first()).toContainText(name ?? "");
});

test("Share makes an image of the themes list", async ({ page }) => {
  await page.goto("/?tab=themes");
  await page.getByRole("button", { name: "Share the themes as an image" }).click();
  await expect(page.getByRole("dialog").getByRole("img", { name: /^Themes, Today/ })).toBeVisible();
});

test("3D period sits between Today and 1W", async ({ page }) => {
  await page.goto("/?tab=themes");
  const periods = page.getByRole("group", { name: "Period" }).getByRole("button");
  await expect(periods).toHaveText(["TodayT", "3D", "1W", "1M", "3M"].map((t) => new RegExp(t === "TodayT" ? "^(Today|T)" : `^${t}$`)));
  await periods.nth(1).click();
  await expect(periods.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/Nifty 50 3D/)).toBeVisible();
});

test("market mood, badges and the Setups drawer", async ({ page }) => {
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Themes" }).click();
  // Open on every visit; the header folds it to one line and back.
  const mood = page.locator("details.market-mood");
  await expect(mood).toHaveAttribute("open", "");
  await expect(mood.getByRole("img", { name: /Market mood \d{1,3} of 100, (Extreme fear|Fear|Greed|Extreme greed)/ })).toBeVisible();
  await expect(mood).toContainText(/Breadth \d+% > 50 EMA/);
  await mood.locator(".mood-summary").click();
  await expect(mood).not.toHaveAttribute("open", "");
  await expect(mood.locator(".mood-badge")).toContainText(/(Fear|Greed)\s*\d{1,3}/);
  await page.reload();
  await expect(page.locator("details.market-mood")).toHaveAttribute("open", "");
  await expect(page.locator(".state-days").first()).toBeVisible();
  await page.getByRole("button", { name: /^Setups/ }).click();
  const drawer = page.getByRole("dialog", { name: "Setups in strong themes" });
  await expect(drawer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
});

test("market health: five checks with their history; one line on a phone until it's opened", async ({ page }) => {
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Themes" }).click();
  const card = page.locator("details.market-health");
  await expect(card).toHaveAttribute("open", "");
  await expect(card.locator(".mh-summary")).toContainText(/Healthy\s*4 of 5 good/);
  await expect(card.locator(".mh-tile")).toHaveCount(5);
  await expect(card.getByRole("img")).toHaveCount(5);
  await expect(card.locator(".mh-mark.bad")).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?tab=themes");
  await expect(card).not.toHaveAttribute("open", "");
  await card.locator(".mh-summary").click();
  await expect(card.locator(".mh-tile").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("Map: themes by quadrant, a path for the one picked, past sessions, and into the list", async ({ page }) => {
  await page.goto("/?tab=themes");
  await page.getByRole("button", { name: "Map", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "Theme rotation map" });
  await expect(drawer.getByRole("img", { name: /Rotation map on .+ Emerging/ })).toBeVisible();
  const all = await drawer.locator(".map-dot").count();
  await expect(drawer.locator(".map-table tbody tr")).toHaveCount(all);
  await expect(drawer.locator(".map-path")).toHaveCount(5);
  // One state only.
  const leading = drawer.getByRole("button", { name: /^Leading \d+$/ });
  await leading.click();
  expect(await drawer.locator(".map-dot").count()).toBeLessThan(all);
  await expect(drawer.locator(".map-dot:not(.leading)")).toHaveCount(0);
  await drawer.getByRole("button", { name: "All", exact: true }).click();
  // Pick from the table: its path alone; and on the map itself.
  const row = drawer.locator(".map-table button").nth(6);
  const name = ((await row.textContent()) ?? "").split(",")[0];
  await row.click();
  await expect(drawer.locator(".map-path")).toHaveCount(1);
  await expect(drawer.getByRole("status")).toContainText(name);
  await drawer.locator(".map-dot[data-picked]").click();
  await expect(drawer.getByRole("status")).toBeHidden();
  // Back in time, then play to the end.
  const today = await drawer.locator(".map-day").textContent();
  await drawer.getByRole("slider", { name: "Session" }).fill("16");
  await expect(drawer.locator(".map-day")).not.toHaveText(today ?? "");
  await drawer.getByRole("button", { name: "Play the last sessions" }).click();
  await expect(drawer.locator(".map-day")).toHaveText(today ?? "");
  await expect(drawer.getByRole("button", { name: "Play the last sessions" })).toBeVisible();
  // Into the list.
  await row.click();
  await drawer.getByRole("button", { name: "Open theme" }).click();
  await expect(drawer).toBeHidden();
  await expect(page.locator(".theme-item[data-open='true'] .theme-name-line").first()).toContainText(name);
});

test("phone: the Map to Share buttons never run into each other, even on a narrow one", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/?tab=themes");
  await expect(page.locator(".theme-map-button").first()).toBeVisible();
  const spill = await page.locator(".theme-map-button").evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).length);
  expect(spill).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("Strong themes chip filters the screener to strong-theme stocks", async ({ page }) => {
  await page.goto("/?tab=breakout");
  const chip = (await filters(page)).getByRole("button", { name: "Strong themes" });
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  for (const tag of await page.locator(".stock-theme-tag").all()) await expect(tag).toHaveClass(/state-(leading|emerging)/);
});

test("Early list opens with reasons for each stock", async ({ page }) => {
  await page.goto("/?tab=themes");
  await page.getByRole("button", { name: /^Early/ }).click();
  const drawer = page.getByRole("dialog", { name: "Early list" });
  await expect(drawer).toBeVisible();
  const rows = drawer.locator("tbody tr");
  if ((await rows.count()) > 0) await expect(rows.first().locator(".early-why").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
});

test("one tap flips the theme order: strongest first, then weakest first", async ({ page }) => {
  await page.goto("/?tab=themes");
  const rows = page.locator(".theme-row .theme-name-line");
  await expect(rows.first()).toBeVisible();
  const names = async () => (await rows.allTextContents()).map((t) => t.trim());
  const before = await names();
  const flip = page.getByRole("button", { name: /Sort: strongest first/ });
  await flip.click();
  await expect(page.getByRole("button", { name: /Sort: weakest first/ })).toHaveAttribute("aria-pressed", "true");
  expect(await names()).toEqual([...before].reverse());
  // Works with any sort: Move over 1M, lowest first.
  await page.getByRole("group", { name: "Period" }).getByRole("button", { name: "1M" }).click();
  await page.getByRole("group", { name: "Sort by" }).getByRole("button", { name: "Move" }).click();
  const moves = await page.locator(".theme-row .theme-ret").evaluateAll((els) => els.map((e) => parseFloat((e.textContent ?? "").replace(/\u2212/g, "-").replace(/[^0-9.+-]/g, ""))));
  for (let i = 1; i < moves.length; i++) expect(moves[i]).toBeGreaterThanOrEqual(moves[i - 1]);
});

test("the Timeline has the same Sort button", async ({ page }) => {
  await page.goto("/?tab=themes");
  await page.getByRole("button", { name: /Timeline/ }).click();
  const dialog = page.getByRole("dialog", { name: "Theme timeline" });
  const names = async () => (await dialog.locator(".timeline-row:not(.timeline-head) .timeline-name").allTextContents()).map((t) => t.trim());
  const before = await names();
  expect(before.length).toBeGreaterThan(1);
  await dialog.getByRole("button", { name: /Sort: strongest first/ }).click();
  await expect(dialog.getByRole("button", { name: /Sort: weakest first/ })).toHaveAttribute("aria-pressed", "true");
  expect(await names()).toEqual([...before].reverse());
});

test("Themes search finds a theme and a stock; a stock opens its card", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Themes" }).click();
  const box = page.getByRole("combobox", { name: "Search themes and stocks" });
  await box.fill("defence");
  await expect(page.getByRole("option", { name: /Defence/ }).first()).toBeVisible();
  await box.fill("BEL");
  await page.getByRole("option", { name: /^BEL/ }).first().click();
  const card = page.getByRole("dialog", { name: "BEL" });
  await expect(card).toBeVisible();
  await expect(card.getByRole("heading", { name: "Themes" })).toBeVisible();
  await expect(card.getByRole("heading", { name: "Elsewhere in LuxBoom" })).toBeVisible();
  await expect(card.getByRole("link", { name: "RT", exact: true })).toHaveAttribute("href", "/?tab=rt");
  await expect(card.getByRole("link", { name: /Open chart/ })).toHaveAttribute("href", "/chart/NSE/BEL");
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
});
