import sharp from "sharp";
import { expect, test, type Page } from "@playwright/test";

// The in-app chart (demo build: real candles from tests/fixtures/charts, drawings in the browser).

const chart = (page: Page) => page.getByTestId("chart");

async function open(page: Page, path = "/chart/NSE/RELIANCE") {
  await page.goto(path);
  await expect(chart(page).locator("canvas").first()).toBeVisible();
  // The loader lifts once the page has settled; then the chart takes clicks and drags.
  await expect(page.locator(".ct-loading")).toHaveCount(0);
}

/** An item of the toolbar's ••• menu. */
async function more(page: Page, name: string) {
  await page.getByRole("toolbar", { name: "Chart toolbar" }).getByRole("button", { name: /^More/ }).click();
  await page.getByRole("menu", { name: "More" }).getByRole("menuitem", { name }).click();
}
const typeButton = (page: Page) => page.getByRole("button", { name: /^Chart type: / });
async function pickType(page: Page, name: string) {
  await typeButton(page).click();
  await page.getByRole("menuitemradio", { name, exact: true }).click();
}
/** A drawing tool, from the left bar's ••• panel. */
async function anyTool(page: Page, name: string) {
  await page.getByRole("button", { name: "All drawing tools" }).click();
  await page.getByRole("dialog", { name: "All drawing tools" }).getByRole("button", { name, exact: true }).click();
}

/** Clicks at a fraction of the chart's size (main pane is the top part). */
async function clickAt(page: Page, fx: number, fy: number) {
  const box = (await chart(page).boundingBox())!;
  // KLineCharts treats a second press within 500 ms of the last one as a possible double-click and,
  // when the two are far apart, drops it. A person takes longer than that to aim at the next point.
  await page.waitForTimeout(550);
  // Moving first, in steps, as a hand would: the chart tracks the pointer while drawing.
  await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy, { steps: 5 });
  await page.mouse.down();
  await page.waitForTimeout(50);
  await page.mouse.up();
}

test("shows the stock, its last close and the three indicators (the Deviation channel starts off)", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("RELIANCE");
  await expect(page.getByLabel("Last close")).toContainText("1,341.60");
  await expect(chart(page)).toHaveAttribute("aria-label", "RELIANCE daily chart with LuxBoom, LuxRS, LuxVol");
});

test("a surveillance badge sits by the price and explains itself", async ({ page }) => {
  await open(page, "/chart/NSE/WIPRO");
  const badge = page.getByRole("button", { name: /Enhanced surveillance, stage 1/ });
  await expect(badge).toHaveText("ESM 1");
  await badge.click();
  await expect(page.getByRole("dialog", { name: "Surveillance on WIPRO" })).toContainText("no intraday trading");
  await badge.click();
  await expect(page.getByRole("dialog", { name: "Surveillance on WIPRO" })).toHaveCount(0);
});

test("indicator logic never reaches the browser", async ({ page }) => {
  const scripts: string[] = [];
  page.on("response", async (r) => {
    if (r.url().endsWith(".js")) scripts.push(await r.text().catch(() => ""));
  });
  await open(page);
  await page.waitForLoadState("networkidle");
  const all = scripts.join("\n");
  for (const marker of ["dotHigh", "breakoutFrom", "weeklyOnDaily", "highestDown"]) expect(all).not.toContain(marker);
  // Nothing on the page names how the signals are made, and neither do our scripts. (The chart library
  // itself ships a stock MACD indicator, so the bare word is in its code; our own wording must not be.)
  const html = await page.content();
  for (const word of [/macd/i, /ema ?12\b/i, /ema ?26\b/i]) expect(html).not.toMatch(word);
  for (const phrase of [/macd (below|above)/i, /macd signal/i, /ema 12 . ema 26/i, /signal sma/i]) expect(all).not.toMatch(phrase);
  // The settings panel shows styles only (no inputs).
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("button", { name: "LuxBoom settings" }).click();
  const panel = page.getByRole("dialog", { name: "LuxBoom V5.02" });
  await expect(panel.getByRole("tab")).toHaveCount(0);
  await expect(panel).not.toContainText(/macd|signal sma|bars/i);
});

test("LuxBoom settings: EMA clouds are off until ticked, and the tick is kept", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("button", { name: "LuxBoom settings" }).click();
  const clouds = page.getByRole("dialog", { name: "LuxBoom V5.02" }).getByRole("checkbox", { name: "Clouds around EMA 10, 20 and 50" });
  await expect(clouds).not.toBeChecked();
  await clouds.check();
  await page.reload();
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("button", { name: "LuxBoom settings" }).click();
  await expect(clouds).toBeChecked();
});

test("top toolbar: daily, weekly and monthly candles, chart types, and coming-soon buttons that do nothing", async ({ page }) => {
  await page.setViewportSize({ width: 1700, height: 900 });
  await open(page);
  const bar = page.getByRole("toolbar", { name: "Chart toolbar" });
  await bar.getByRole("radio", { name: "W", exact: true }).click();
  await expect(page).toHaveURL(/\?tf=W$/);
  await expect(page.getByText(/^Weekly ·/)).toBeVisible();
  await bar.getByRole("radio", { name: "M", exact: true }).click();
  await expect(page).toHaveURL(/\?tf=M$/);
  await expect(page.getByText(/^Monthly ·/)).toBeVisible();
  await bar.getByRole("radio", { name: "D", exact: true }).click();
  await expect(page.getByText(/^Daily ·/)).toBeVisible();

  await pickType(page, "Line");
  await expect(typeButton(page)).toHaveAccessibleName("Chart type: Line");
  await pickType(page, "Candles");

  for (const name of ["4h: coming soon"]) {
    await bar.getByRole("button", { name }).click({ force: true });
    await expect(bar.getByRole("button", { name })).toHaveAttribute("aria-disabled", "true");
  }
  await expect(page.getByText(/^Daily ·/)).toBeVisible();
});

test("indicators can be switched off and stay off", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("checkbox", { name: /LuxVol/ }).click();
  await expect(chart(page)).toHaveAttribute("aria-label", "RELIANCE daily chart with LuxBoom, LuxRS");
  await page.reload();
  await expect(chart(page).locator("canvas").first()).toBeVisible();
  await expect(chart(page)).toHaveAttribute("aria-label", "RELIANCE daily chart with LuxBoom, LuxRS");
});

test("a trend line is drawn, saved, and back after a reload", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Trend line" }).click();
  await expect(page.getByRole("status")).toContainText("Trend line");
  await clickAt(page, 0.3, 0.3);
  await clickAt(page, 0.6, 0.2);
  await expect(page.getByText("Drawings saved")).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("lb_drawings:NSE:RELIANCE") ?? "[]"));
  expect(saved).toHaveLength(1);
  expect(saved[0].name).toBe("segment");
  expect(saved[0].points).toHaveLength(2);

  await page.reload();
  await expect(chart(page).locator("canvas").first()).toBeVisible();
  // Clicking on the restored line selects it; delete it with the hint's button.
  // The line runs from (0.3, 0.3) to (0.6, 0.2); press on its middle.
  await clickAt(page, 0.45, 0.25);
  await page.getByRole("button", { name: "Delete drawing" }).click();
  await expect(page.getByText("Drawings saved")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("lb_drawings:NSE:RELIANCE") ?? "[]"))).toHaveLength(0);
});

test("text is typed right on the chart, with no dialog", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Text" }).click();
  await clickAt(page, 0.5, 0.3);
  const editor = page.getByRole("textbox", { name: "Text on the chart" });
  await expect(editor).toBeFocused();
  // Shift + Enter starts a new line; a click elsewhere finishes.
  await page.keyboard.type("Base");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("breakout");
  await expect(editor).toBeVisible();
  await clickAt(page, 0.8, 0.8);
  await expect(editor).toHaveCount(0);
  await expect(page.getByText("Drawings saved")).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("lb_drawings:NSE:RELIANCE") ?? "[]"));
  expect(saved[0]).toMatchObject({ name: "lbText", text: "Base\nbreakout" });

  // Double-clicking it to edit doesn't move the words: the ink is in the same place in the editor.
  const box = (await chart(page).boundingBox())!;
  const at = { x: box.x + box.width * 0.5, y: box.y + box.height * 0.3 };
  const clip = { x: at.x - 10, y: at.y - 10, width: 120, height: 60 };
  await page.mouse.move(box.x + 5, box.y + box.height - 5);
  await page.waitForTimeout(300);
  const inkTop = async (png: Buffer) => {
    const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
    let top = -1, left = 1e9;
    // Inside the editor's border (inset 4 px) only.
    for (let y = 14; y < info.height - 4; y++)
      for (let x = 12; x < info.width - 4; x++) {
        const i = (y * info.width + x) * info.channels;
        if (data[i + 2] > 180 && data[i] < 140 && data[i + 1] < 170) {
          if (top < 0) top = y;
          left = Math.min(left, x);
        }
      }
    return { top, left };
  };
  const before = await inkTop(await page.screenshot({ clip }));
  await page.waitForTimeout(600);
  await page.mouse.dblclick(at.x + 12, at.y + 8);
  await expect(editor).toBeFocused();
  // Its blue border is not ink (the text snaps to a candle, so the border can fall inside the picture).
  await editor.evaluate((el) => (el.style.borderColor = "transparent"));
  await page.waitForTimeout(200);
  const after = await inkTop(await page.screenshot({ clip }));
  expect(before.top).toBeGreaterThan(0);
  expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(1);
  expect(Math.abs(after.left - before.left)).toBeLessThanOrEqual(1);
});

test("a selected drawing gets a style bar: outline, fill, colour with opacity, line width", async ({ page }) => {
  await open(page);
  const drawings = () => page.evaluate(() => JSON.parse(localStorage.getItem("lb_drawings:NSE:RELIANCE") ?? "[]"));
  await expect(page.getByRole("button", { name: "Rectangle" })).toBeEnabled();
  await page.getByRole("button", { name: "Rectangle" }).click();
  await clickAt(page, 0.3, 0.2);
  await clickAt(page, 0.5, 0.4);
  await expect.poll(async () => (await drawings()).length).toBe(1);
  // A new drawing stays selected, with its style bar.
  const bar = page.getByRole("toolbar", { name: "Drawing style" });
  await expect(bar).toBeVisible();
  await bar.getByRole("button", { name: "Line width" }).click();
  await bar.getByRole("menuitemradio", { name: "2px" }).click();
  await bar.getByRole("switch", { name: "Fill" }).click();
  await bar.getByRole("button", { name: "Outline colour" }).click();
  await page.getByRole("option", { name: "#f23645" }).first().click();
  await expect.poll(async () => (await drawings())[0].style).toMatchObject({ width: 2, fillOn: false, color: "#f23645" });
  // The next rectangle starts with the same look.
  const styles = await page.evaluate(() => JSON.parse(localStorage.getItem("lb_tool_styles") ?? "{}"));
  expect(styles.rect).toMatchObject({ width: 2 });
});

test("clear all needs a second tap", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Horizontal line" }).click();
  await clickAt(page, 0.5, 0.3);
  await expect(page.getByText("Drawings saved")).toBeVisible();
  await page.getByRole("button", { name: "Clear all drawings" }).click();
  await expect(page.getByRole("status")).toContainText("again");
  await page.getByRole("button", { name: /Tap again/ }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_drawings:NSE:RELIANCE") ?? "[]").length)).toBe(0);
});

test("unknown exchanges and odd symbols are not found", async ({ page }) => {
  expect((await page.goto("/chart/NYSE/AAPL"))?.status()).toBe(404);
  expect((await page.goto("/chart/NSE/%3Cscript%3E"))?.status()).toBe(404);
});

test("indicator settings: colour with opacity and thickness can be changed, kept, and reset", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("button", { name: "LuxRS settings" }).click();
  const panel = page.getByRole("dialog", { name: "LuxRS V05.02" });
  await panel.getByRole("button", { name: "SMA 50 colour" }).click();
  const picker = page.getByRole("dialog", { name: "SMA 50 colour" });
  await picker.getByRole("button", { name: "Custom colour" }).click();
  await picker.getByLabel("Hex colour").fill("123456");
  await picker.getByLabel("Opacity percent").fill("50");
  await page.keyboard.press("Escape");
  await panel.getByRole("radiogroup", { name: "SMA 50 thickness" }).getByRole("radio", { name: "3 px" }).click();
  const prefs = () => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").styles);
  expect(await prefs()).toEqual({ colors: { rsSlow: "#12345680" }, widths: { rsSlow: 3 } });

  // Kept after a reload, then back to the defaults.
  await page.reload();
  await expect(chart(page).locator("canvas").first()).toBeVisible();
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("button", { name: "LuxRS settings" }).click();
  await expect(panel.getByRole("radiogroup", { name: "SMA 50 thickness" }).getByRole("radio", { name: "3 px" })).toHaveAttribute("aria-checked", "true");
  await panel.getByRole("button", { name: "Reset to defaults" }).click();
  await expect(panel.getByRole("radiogroup", { name: "SMA 50 thickness" }).getByRole("radio", { name: "1 px" })).toHaveAttribute("aria-checked", "true");
  expect(await prefs()).toEqual({ colors: {}, widths: {} });
});

test("the stock name opens a search to change stock, and the timeline drags like TradingView", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "RELIANCE NSE, change stock" }).click();
  const search = page.getByRole("dialog", { name: "Search stocks" }).getByLabel("Search stocks");
  await search.fill("tcs");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/chart\/NSE\/TCS$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("TCS");

  // Dragging the time scale to the right squeezes the candles towards the right (more on screen), as on TradingView.
  await expect(chart(page).locator("canvas").first()).toBeVisible();
  const box = (await chart(page).boundingBox())!;
  const y = box.y + box.height - 10;
  const before = await page.evaluate(() => document.querySelector("[data-testid=chart]")!.getAttribute("data-bar-space"));
  await page.mouse.move(box.x + 400, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 600, y, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => Number(document.querySelector("[data-testid=chart]")!.getAttribute("data-bar-space")))).toBeLessThan(Number(before));
});

test("info table rows can be picked", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Indicators" }).click();
  // The menu lists only the three indicators; table rows are in LuxBoom's settings.
  await expect(page.getByRole("checkbox")).toHaveCount(14); // the demo is an admin: Tight pivots and Tightness too
  await page.getByRole("button", { name: "LuxBoom settings" }).click();
  await page.getByRole("dialog", { name: "LuxBoom V5.02" }).getByRole("checkbox", { name: "Distance from EMA 10" }).check();
  const rows = () => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").boom?.tableRows);
  expect(await rows()).toMatchObject({ adr: true, rsi: true, from52: true, high52: false, ema10: true });
});

test("chart type: Candles, Bars, Volume candles, Heikin Ashi or Line, remembered", async ({ page }) => {
  await open(page);
  await typeButton(page).click();
  await expect(page.getByRole("menuitemradio")).toHaveCount(5);
  await page.keyboard.press("Escape");
  await pickType(page, "Bars");
  await page.reload();
  await expect(typeButton(page)).toHaveAccessibleName("Chart type: Bars");
  await pickType(page, "Heikin Ashi");
  await expect(typeButton(page)).toHaveAccessibleName("Chart type: Heikin Ashi");
  await page.reload();
  await expect(typeButton(page)).toHaveAccessibleName("Chart type: Heikin Ashi");
});

test("A puts a hand-scaled price scale back to auto, L switches to log, » returns to the latest candle", async ({ page }) => {
  await open(page);
  const A = page.getByRole("button", { name: "Auto-fit price scale", includeHidden: true });
  // Hidden until the price scale is hovered, as on TradingView.
  await expect(A).toBeHidden();
  const scale = (await A.boundingBox())!;
  await page.mouse.move(scale.x + 10, scale.y - 100);
  await expect(A).toBeVisible();
  await expect(A).toHaveAttribute("aria-pressed", "true");
  // Drag the price scale (squeeze it): auto-fit goes off.
  await page.mouse.move(scale.x + 10, scale.y - 200);
  await page.mouse.down();
  await page.mouse.move(scale.x + 10, scale.y - 120, { steps: 8 });
  await page.mouse.up();
  await expect(A).toHaveAttribute("aria-pressed", "false");
  await A.click();
  await expect(A).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Logarithmic price scale" }).click();
  await expect(page.getByRole("button", { name: "Logarithmic price scale" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").logScale)).toBe(true);

  // LuxVol has A and L too.
  const volL = page.getByRole("button", { name: "Logarithmic LuxVol scale", includeHidden: true });
  const vb = (await volL.boundingBox())!;
  await page.mouse.move(vb.x + 4, vb.y - 30);
  await volL.click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").logVol)).toBe(true);

  // Scroll back in time: » appears and brings the latest candle back.
  const box = (await chart(page).boundingBox())!;
  await page.mouse.move(box.x + 200, box.y + 150);
  await page.mouse.down();
  await page.mouse.move(box.x + 700, box.y + 150, { steps: 10 });
  await page.mouse.up();
  const latest = page.getByRole("button", { name: "Scroll to the latest candle" });
  await expect(latest).toBeVisible();
  await latest.click();
  await expect(latest).toBeHidden();
});

test("changing stock swaps the candles in the same chart, keeps the zoom, and each stock keeps its own drawings", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Horizontal line" }).click();
  await clickAt(page, 0.5, 0.3);
  await expect(page.getByText("Drawings saved")).toBeVisible();
  // Mark the canvas: a rebuilt chart would come with new canvases.
  await chart(page).locator("canvas").first().evaluate((c) => c.setAttribute("data-mark", "same"));
  const zoom = await chart(page).getAttribute("data-bar-space");

  await page.getByRole("button", { name: "RELIANCE NSE, change stock" }).click();
  const search = page.getByRole("dialog", { name: "Search stocks" }).getByLabel("Search stocks");
  await search.fill("TCS");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/chart\/NSE\/TCS$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("TCS");
  await expect(chart(page).locator("canvas[data-mark=same]")).toHaveCount(1);
  expect(await chart(page).getAttribute("data-bar-space")).toBe(zoom);
  expect(await page.evaluate(() => localStorage.getItem("lb_drawings:NSE:TCS"))).toBeNull();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("lb_drawings:NSE:RELIANCE") ?? "[]").length)).toBe(1);
});

test("stock search: opens on the list the chart came from, searches names, suggests, and opens with the keyboard", async ({ page }) => {
  // Open a chart from the GD Breakout tab, so the search starts on it.
  await page.goto("/?tab=breakout");
  const first = page.locator("tbody .symbol").first();
  const symbol = (await first.innerText()).trim();
  const [tab] = await Promise.all([page.context().waitForEvent("page"), first.click()]);
  await expect(tab.getByTestId("chart").locator("canvas").first()).toBeVisible();
  await tab.getByRole("button", { name: `${symbol} NSE, change stock` }).click();
  const search = tab.getByRole("dialog", { name: "Search stocks" });
  await expect(search.getByRole("tab", { name: /^Breakout/ })).toHaveAttribute("aria-selected", "true");
  await expect(search.getByRole("option", { name: new RegExp(symbol) }).first()).toBeVisible();

  // All, empty: suggestions, with this stock recently viewed.
  await search.getByRole("tab", { name: "All" }).click();
  await expect(search.getByText("Recently viewed")).toBeVisible();

  // By company name, then Enter opens the best match.
  await search.getByLabel("Search stocks").fill("tata consultancy");
  await expect(search.getByRole("option").first()).toContainText("TCS");
  await search.getByLabel("Search stocks").press("Enter");
  await expect(tab).toHaveURL(/\/chart\/NSE\/TCS$/);
  await expect(search).toBeHidden();
});

test("chart settings: watermark on / off with its own colour, and reset back to the defaults", async ({ page }) => {
  await open(page);
  await more(page, "Chart settings");
  const panel = page.getByRole("dialog", { name: "Chart settings" });
  const box = panel.getByRole("checkbox", { name: "Ticker and timeframe" });
  // Off by default; a member can switch it on, and it stays on.
  await expect(box).not.toBeChecked();
  await box.check();
  const prefs = () => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").boom ?? {});
  expect((await prefs()).symbolMark).toBe(true);
  await page.reload();
  await expect(chart(page).locator("canvas").first()).toBeVisible();
  expect((await prefs()).symbolMark).toBe(true);

  // Reset: a second tap confirms; everything goes back to the defaults.
  await more(page, "Chart settings");
  await panel.getByRole("button", { name: "Reset to default view" }).click();
  await panel.getByRole("button", { name: "Tap again to reset" }).click();
  await expect(chart(page).locator("canvas").first()).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("lb_chart_prefs"))).toBeNull();
});

test("drawing like TradingView: press-drag-release draws a rectangle, the brush draws freehand", async ({ page }) => {
  await open(page);
  const drawings = () => page.evaluate(() => JSON.parse(localStorage.getItem("lb_drawings:NSE:RELIANCE") ?? "[]"));
  const box = (await chart(page).boundingBox())!;
  const drag = async (fx0: number, fy0: number, fx1: number, fy1: number) => {
    await page.waitForTimeout(600);
    await page.mouse.move(box.x + box.width * fx0, box.y + box.height * fy0);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * ((fx0 + fx1) / 2), box.y + box.height * ((fy0 + fy1) / 2), { steps: 6 });
    await page.mouse.move(box.x + box.width * fx1, box.y + box.height * fy1, { steps: 6 });
    await page.mouse.up();
  };
  await expect(page.getByRole("button", { name: "Rectangle" })).toBeEnabled();
  await page.getByRole("button", { name: "Rectangle" }).click();
  await drag(0.3, 0.2, 0.5, 0.35);
  await expect.poll(async () => (await drawings()).length).toBe(1);
  expect((await drawings())[0]).toMatchObject({ name: "rect" });
  expect((await drawings())[0].points).toHaveLength(2);

  await anyTool(page, "Brush");
  await drag(0.2, 0.4, 0.45, 0.3);
  await expect.poll(async () => (await drawings()).length).toBe(2);
  expect((await drawings())[1].name).toBe("lbBrush");
  // A pen stroke: every bit of movement, between candles too (fractions of a bar), not snapped.
  const path: number[] = (await drawings())[1].path;
  expect(path.length).toBeGreaterThan(20);
  expect(path.filter((_, k) => k % 2 === 0).some((d) => !Number.isInteger(d))).toBe(true);
});

test("a drawing made on another device while this chart is open is kept, twice in a row", async ({ page }) => {
  await open(page);
  const key = "lb_drawings:NSE:RELIANCE";
  const names = () => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? "[]") as { name: string }[]).map((d) => d.name).sort(), key);
  const elsewhere = (v: number) =>
    page.evaluate(([k, value]) => {
      const list = JSON.parse(localStorage.getItem(k as string) ?? "[]") as object[];
      localStorage.setItem(k as string, JSON.stringify([...list, { name: "horizontalStraightLine", points: [{ t: Date.UTC(2026, 0, 5), v: value }] }]));
    }, [key, v] as const);
  const box = (await chart(page).boundingBox())!;
  const rect = async (fx: number) => {
    await page.getByRole("button", { name: "Rectangle" }).click();
    await page.waitForTimeout(600);
    await page.mouse.move(box.x + box.width * fx, box.y + box.height * 0.2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * (fx + 0.1), box.y + box.height * 0.3, { steps: 6 });
    await page.mouse.up();
  };
  await expect(page.getByRole("button", { name: "Rectangle" })).toBeEnabled();
  await elsewhere(1000);
  await rect(0.2);
  await expect.poll(names).toEqual(["horizontalStraightLine", "rect"]);
  await elsewhere(1100);
  await rect(0.5);
  await expect.poll(names).toEqual(["horizontalStraightLine", "horizontalStraightLine", "rect", "rect"]);
});

test("the sidebar can be reordered by dragging, and the cursor mode is kept", async ({ page }) => {
  await open(page);
  const tools = page.getByRole("navigation", { name: "Drawing tools" });
  await page.getByRole("button", { name: "All drawing tools" }).click();
  await page.getByRole("button", { name: "Keep Brush in the left bar" }).click();
  await page.keyboard.press("Escape");
  await tools.getByRole("button", { name: "Brush" }).dragTo(tools.getByRole("button", { name: "Trend line" }));
  const order = () => page.evaluate(() => JSON.parse(localStorage.getItem("lb_tool_order") ?? "[]"));
  expect((await order())[0]).toBe("lbBrush");
  await tools.getByRole("button", { name: "Cursor: Cross" }).click();
  await page.getByRole("menuitemradio", { name: "Arrow" }).click();
  await expect(chart(page)).toHaveAttribute("data-cursor", "pointer");
  await page.reload();
  await expect(chart(page)).toHaveAttribute("data-cursor", "pointer");
  const labels = await tools.locator(".ct-tool").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  expect(labels).toEqual(["Cursor: Arrow", "Brush", "Trend line", "Horizontal line", "Rectangle", "Text", "Date and price range", "Fib retracement", "All drawing tools", "Magnet: snap to prices", "Hide drawings", "Clear all drawings"]);
});

test("demonstration is on only when picked; any drawing tool goes back to the cross", async ({ page }) => {
  await open(page);
  const tools = page.getByRole("navigation", { name: "Drawing tools" });
  await tools.getByRole("button", { name: /^Cursor/ }).click();
  await page.getByRole("menuitemradio", { name: "Demonstration" }).click();
  await expect(chart(page)).toHaveAttribute("data-cursor", "demo");
  await tools.getByRole("button", { name: "Trend line" }).click();
  await expect(tools.getByRole("button", { name: "Cursor: Cross" })).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Escape");
  await tools.getByRole("button", { name: /^Cursor/ }).click();
  await page.getByRole("menuitemradio", { name: "Demonstration" }).click();
  await page.reload();
  await expect(chart(page)).toHaveAttribute("data-cursor", "cross");
});

test("emoji panel opens beside the tool bar, scrolls down, and places the emoji", async ({ page }) => {
  await open(page);
  const tools = page.getByRole("navigation", { name: "Drawing tools" });
  await tools.getByRole("button", { name: "Text" }).hover();
  await expect(page.getByRole("tooltip")).toHaveText("Text");
  await anyTool(page, "Emoji");
  const panel = page.getByRole("dialog", { name: "Emojis" });
  await expect(panel).toBeVisible();
  const list = panel.locator(".ep-list");
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight && el.scrollWidth <= el.clientWidth)).toBe(true);
  await panel.getByRole("tab", { name: "Hands" }).click();
  await panel.getByRole("button", { name: "👍" }).click();
  await expect(panel).toHaveCount(0);
  await clickAt(page, 0.5, 0.3);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_drawings:NSE:RELIANCE") ?? "[]")[0]?.emoji)).toBe("👍");

  // Selected, it gets a box with corner handles (no size list); dragging a corner makes it bigger.
  const bar = page.getByRole("toolbar", { name: "Drawing style" });
  if (!(await bar.isVisible())) await clickAt(page, 0.5, 0.3);
  await expect(bar).toBeVisible();
  await expect(bar.getByRole("combobox", { name: "Size" })).toHaveCount(0);
  const box = (await chart(page).boundingBox())!;
  const c = { x: box.x + box.width * 0.5, y: box.y + box.height * 0.3 };
  const corner = 28 * 0.6 + 2;
  await page.waitForTimeout(600);
  await page.mouse.move(c.x + corner, c.y + corner);
  await page.mouse.down();
  await page.mouse.move(c.x + corner + 10, c.y + corner + 10, { steps: 3 });
  await page.mouse.move(c.x + 40, c.y + 40, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_drawings:NSE:RELIANCE") ?? "[]")[0]?.style?.size)).toBeGreaterThan(50);
  // It stayed where it was.
  const pt = await page.evaluate(() => JSON.parse(localStorage.getItem("lb_drawings:NSE:RELIANCE") ?? "[]")[0]?.points?.length);
  expect(pt).toBe(1);
});

test("deviation channel: its own indicator; can extend right, kept with the settings, kept with the settings", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("button", { name: "Deviation channel settings" }).click();
  const extend = page.getByRole("checkbox", { name: "Extend right" });
  await expect(extend).not.toBeChecked();
  await extend.check();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").boom?.channelExtend)).toBe(true);
  await page.reload();
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("button", { name: "Deviation channel settings" }).click();
  await expect(page.getByRole("checkbox", { name: "Extend right" })).toBeChecked();
});

test("LuxRS marks: their size can be set (four steps)", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("button", { name: "LuxRS settings" }).click();
  const size = page.getByRole("radiogroup", { name: "RS new high size" });
  await expect(size.getByRole("radio", { name: "Size 2" })).toHaveAttribute("aria-checked", "true");
  await size.getByRole("radio", { name: "Size 4" }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").styles?.widths?.rsNewHigh)).toBe(4);
});

test("the brush stays on for stroke after stroke; other tools are picked each time", async ({ page }) => {
  await open(page);
  const tools = page.getByRole("navigation", { name: "Drawing tools" });
  await tools.getByRole("button", { name: "Horizontal line" }).click();
  await clickAt(page, 0.5, 0.2);
  await expect(tools.getByRole("button", { name: "Horizontal line" })).toHaveAttribute("aria-pressed", "false");

  const box = (await chart(page).boundingBox())!;
  await anyTool(page, "Brush");
  for (const fy of [0.3, 0.4]) {
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * fy);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * (fy + 0.05), { steps: 10 });
    await page.mouse.up();
  }
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_drawings:NSE:RELIANCE") ?? "[]").length)).toBe(3);
  const all = tools.getByRole("button", { name: "All drawing tools" });
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(all).toHaveAttribute("aria-pressed", "false");
});

test("watermark: position (corners or centre) and size, kept with the settings", async ({ page }) => {
  await open(page);
  await more(page, "Chart settings");
  await page.getByRole("checkbox", { name: "Ticker and timeframe" }).check();
  await page.getByRole("radiogroup", { name: "Watermark position" }).getByRole("radio", { name: "Bottom right" }).click();
  await page.getByRole("radiogroup", { name: "Watermark size" }).getByRole("radio", { name: "M" }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").boom)).toMatchObject({ watermarkPos: "br", watermarkSize: 2 });
});

test("snapshot: copy the chart image to the clipboard, or download it", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page);
  await page.getByRole("button", { name: "Snapshot" }).click();
  await page.getByRole("menuitem", { name: "Copy image" }).click();
  await expect(page.getByText("Chart image copied")).toBeVisible();
  const types = await page.evaluate(async () => (await navigator.clipboard.read())[0]?.types ?? []);
  expect(types).toContain("image/png");
  await page.getByRole("button", { name: "Snapshot" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Download image" }).click();
  expect((await download).suggestedFilename()).toMatch(/^luxboom-reliance-daily-.*\.png$/);
});

test("right panel: ticker only, and the up / down keys step through its stocks", async ({ page }) => {
  await open(page);
  await page.getByRole("navigation", { name: "Stock lists" }).getByRole("button", { name: "Breakout" }).click();
  const panel = page.getByRole("complementary", { name: "Breakout" });
  const first = panel.locator(".sp-row").first();
  await expect(first).toBeVisible();
  await expect(panel.locator(".sp-tag")).toHaveCount(0);
  const sym = (await first.locator(".sp-sym").innerText()).trim();
  await first.locator(".sp-go").click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(sym);
  const second = (await panel.locator(".sp-row").nth(1).locator(".sp-sym").innerText()).trim();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(second);
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(sym);
});

test("the chart reaches the window's right edge: no empty strip beside the icons", async ({ page }) => {
  await open(page);
  const gap = await page.evaluate(() => window.innerWidth - document.querySelector(".sp-rail")!.getBoundingClientRect().right);
  expect(gap).toBe(0);
});

test("price action: its own indicator, on from the Indicators menu, each part switchable in its settings", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("checkbox", { name: "Price action" }).click();
  // Its own indicator: on and off apart from LuxBoom.
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").panels?.pac)).toBe(true);
  await expect(chart(page)).toHaveAttribute("aria-label", "RELIANCE daily chart with LuxBoom, Price action, LuxRS, LuxVol");
  await page.getByRole("button", { name: "Price action settings" }).click();
  const fvg = page.getByRole("checkbox", { name: "Fair value gaps: bullish" });
  // Fair value gaps: on by default, the latest 5 (1 to 10 to choose from).
  await expect(fvg).toBeChecked();
  const shown = page.getByRole("combobox", { name: "Fair value gaps shown" });
  await expect(shown).toHaveValue("5");
  await shown.selectOption("10");
  await fvg.uncheck();
  await page.getByRole("checkbox", { name: "Internal structure (dashed lines)" }).uncheck();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").boom)).toMatchObject({ pacFvg: false, pacFvgCount: 10, pacInternal: false });
});

test("menus close on a click elsewhere; indicator switches on the right strip", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Indicators" }).click();
  await expect(page.getByRole("checkbox", { name: /LuxVol/ })).toBeVisible();
  await page.mouse.click(400, 300);
  await expect(page.getByRole("checkbox", { name: /LuxVol/ })).toHaveCount(0);

  // Only starred indicators sit in the right strip.
  const strip = page.getByRole("group", { name: "Indicators" });
  await expect(strip).toHaveCount(0);
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("button", { name: "Star LuxVol" }).click();
  await page.mouse.click(400, 300);
  await strip.getByRole("button", { name: "LuxVol: on" }).click();
  await expect(strip.getByRole("button", { name: "LuxVol: off" })).toBeVisible();
  await expect(chart(page)).toHaveAttribute("aria-label", "RELIANCE daily chart with LuxBoom, LuxRS");
  await strip.getByRole("button", { name: "LuxVol: off" }).click();
  await expect(chart(page)).toHaveAttribute("aria-label", "RELIANCE daily chart with LuxBoom, LuxRS, LuxVol");
});

test("scrolling back to the first candle loads the older years, with the view kept", async ({ page }) => {
  await open(page);
  const box = (await chart(page).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.3);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 300);
  for (let i = 0; i < 10 && !(await page.getByText(/Loaded .* of RELIANCE history/).isVisible()); i++) {
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.3, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(300);
  }
  await expect(page.getByText(/Loaded .* of RELIANCE history/)).toBeVisible();
});

test("LuxRS: compare with another index, Nifty 500 by default, kept with the settings", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("button", { name: "LuxRS settings" }).click();
  const pick = page.getByRole("combobox", { name: "LuxRS compares with" });
  await expect(pick).toHaveValue("^CRSLDX");
  await pick.selectOption({ label: "Nifty 50" });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").rsBench)).toBe("^NSEI");
});

test("DVRS: A and L on its scale as on LuxRS, and the line stays under its table", async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("lb_chart_prefs")) localStorage.setItem("lb_chart_prefs", JSON.stringify({ boom: {}, panels: { boom: true, rs: true, dvrs: true } }));
  });
  await open(page);
  const L = page.getByRole("button", { name: "Logarithmic DVRS scale", includeHidden: true });
  const A = page.getByRole("button", { name: "Auto-fit DVRS scale", includeHidden: true });
  const at = (await L.boundingBox())!;
  await page.mouse.move(at.x + 4, at.y - 60);
  await expect(L).toBeVisible();
  await expect(A).toHaveAttribute("aria-pressed", "true");
  await page.mouse.down();
  await page.mouse.move(at.x + 4, at.y - 25, { steps: 6 });
  await page.mouse.up();
  await expect(A).toHaveAttribute("aria-pressed", "false");
  await A.click();
  await expect(A).toHaveAttribute("aria-pressed", "true");
  // Where the highest point on screen lands, in px from the panel's top.
  const top = () =>
    page.evaluate(() => {
      type C = { getVisibleRange(): { from: number; to: number }; getIndicatorByPaneId(p: string, n: string): { result: { rs?: number }[] }; _drawPanes: { getId(): string; getAxisComponent(): { convertToPixel(v: number): number } }[] };
      const ch = (window as unknown as { __lbChart: C }).__lbChart;
      const { from, to } = ch.getVisibleRange();
      const max = Math.max(...ch.getIndicatorByPaneId("lux_dvrs", "LUXDVRS").result.slice(from, to).map((r) => r.rs ?? 0));
      return ch._drawPanes.find((q) => q.getId() === "lux_dvrs")!.getAxisComponent().convertToPixel(max);
    });
  await expect.poll(top).toBeGreaterThan(32);
  await L.click();
  await expect(L).toHaveAttribute("aria-pressed", "true");
  await expect.poll(top).toBeGreaterThan(32);
  expect(await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("lb_chart_prefs")!); return [p.logDvrs, p.logRs === true]; })).toEqual([true, false]);
  await page.reload();
  await expect(page.getByRole("button", { name: "Logarithmic DVRS scale", includeHidden: true })).toHaveAttribute("aria-pressed", "true");
});

test("DVRS: its own panel, off until switched on, with its own average and marks", async ({ page }) => {
  await open(page);
  const dvrs = () => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").boom ?? {});
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("button", { name: "DVRS settings" }).click();
  const panel = page.getByRole("dialog", { name: "DVRS" });
  await panel.getByText("Show on chart").click();
  await expect(chart(page)).toHaveAttribute("aria-label", "RELIANCE daily chart with LuxBoom, LuxRS, DVRS, LuxVol");
  await expect(panel.getByRole("combobox", { name: "DVRS compares with" })).toHaveValue("^CRSLDX");
  await panel.getByRole("checkbox", { name: "RS new high", exact: true }).uncheck();
  await panel.getByRole("checkbox", { name: "Above a rising average" }).uncheck();
  await expect(panel.getByRole("checkbox", { name: /^Trend Score/ })).toBeChecked();
  await panel.getByRole("checkbox", { name: /^Trend Score/ }).uncheck();
  await panel.getByRole("radio", { name: "SMA" }).click();
  const answer = page.waitForResponse((r) => r.url().endsWith("/ask") && (r.request().postData() ?? "").includes("dvrsAverageFor") && (r.request().postData() ?? "").includes("50"));
  await panel.getByLabel("Length").fill("50");
  await panel.getByLabel("Length").press("Enter");
  expect(await (await answer).json()).toMatchObject({ ok: true });
  expect(await dvrs()).toMatchObject({ dvrsType: "sma", dvrsLength: 50, dvrsNewHigh: false, dvrsBefore: true, dvrsBg: false, dvrsScores: false });
});

test("bar replay: pick a bar, step forward, play, and back to today", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Replay", exact: true }).click();
  const pick = page.getByTestId("replay-select");
  const box = (await pick.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.45, box.y + 200, { steps: 3 });
  await page.mouse.click(box.x + box.width * 0.45, box.y + 200);
  const bar = page.getByRole("toolbar", { name: "Replay controls" });
  const date = page.locator(".rp-date");
  await expect(date).toBeVisible();
  const first = await date.innerText();
  // The chart now ends on the replayed bar: no candles from after it.
  await expect(page.getByText(/^Daily · /)).toContainText(first);
  await bar.getByRole("button", { name: "Forward one bar" }).click();
  await expect(date).not.toHaveText(first);
  const second = await date.innerText();
  await bar.getByRole("button", { name: "Play", exact: true }).click();
  await expect(date).not.toHaveText(second, { timeout: 8000 });
  await page.keyboard.press("Escape");
  await expect(bar).toHaveCount(0);
  await expect(page.getByText(/^Daily · /)).toContainText("4 Dec 2026");
});

test("switching stocks in place survives the page refreshing itself (no jump back to the first chart)", async ({ page }) => {
  await open(page);
  await page.locator(".sp-rail").getByRole("button", { name: "Breakout" }).click();
  const rows = page.locator(".sp-panel .sp-row .sp-go");
  await rows.nth(0).click();
  await expect(page).not.toHaveURL(/RELIANCE/);
  const first = page.url();
  await rows.nth(1).click();
  await expect(page).not.toHaveURL(first);
  const there = new URL(page.url()).pathname;
  // Next.js re-renders the page now and then on the live site (a renewed sign-in cookie, say).
  await page.evaluate(() => (window as unknown as { next: { router: { refresh(): void } } }).next.router.refresh());
  await page.waitForTimeout(2500);
  expect(new URL(page.url()).pathname).toBe(there);
  await expect(page).toHaveTitle(new RegExp(`^${there.split("/").pop()} ·`));
  // Back still leaves the chart for the page before it, not through every stock.
  await page.goBack();
  await expect(page).not.toHaveURL(/\/chart\//);
});

test("a panel whose drawing fails once keeps drawing (never freezes while the others move)", async ({ page }) => {
  await open(page);
  const waiting = await page.evaluate(async () => {
    const ch = (window as unknown as { __lbChart: { _drawPanes: { getId(): string }[]; resize(): void } }).__lbChart;
    const pane = ch._drawPanes.find((q) => q.getId() === "lux_vol")!;
    type Cv = { _requestAnimationId: number; _listener: () => void };
    const cv = Object.values(pane)
      .flatMap((w) => (w && typeof w === "object" ? [w, ...Object.values(w as object)] : []))
      .find((v) => v && typeof v === "object" && "_requestAnimationId" in v && "_listener" in v) as Cv;
    const orig = cv._listener;
    let once = true;
    cv._listener = function (this: unknown) {
      if (once) {
        once = false;
        throw new Error("simulated draw failure");
      }
      return orig.call(this);
    };
    ch.resize();
    await new Promise((r) => setTimeout(r, 300));
    return cv._requestAnimationId;
  });
  // Without the fix the panel stays "waiting" for good (it never draws again).
  expect(waiting).toBe(-1);
});

test("holding a tool (touch) opens its menu without picking the tool", async ({ page }) => {
  await open(page);
  const btn = page.getByRole("navigation", { name: "Drawing tools" }).getByRole("button", { name: "Horizontal line" });
  const b = (await btn.boundingBox())!;
  const at = { clientX: b.x + b.width / 2, clientY: b.y + b.height / 2, pointerType: "touch", bubbles: true, isPrimary: true, pointerId: 7 };
  await btn.dispatchEvent("pointerdown", at);
  await page.waitForTimeout(700);
  await btn.dispatchEvent("pointerup", at);
  await btn.dispatchEvent("click");
  await expect(page.locator(".ct-toolmenu")).toBeVisible();
  await expect(btn).toHaveAttribute("aria-pressed", "false");
});

test("a panel resized while a redraw is waiting takes its new size and keeps moving with the others", async ({ page }) => {
  await open(page);
  const result = await page.evaluate(async () => {
    const ch = (window as unknown as { __lbChart: { _drawPanes: { getId(): string }[]; resize(): void } }).__lbChart;
    const pane = ch._drawPanes.find((q) => q.getId() === "lux_rs")!;
    type Cv = { _requestAnimationId: number; _pixelHeight: number; _nextPixelWidth: number; _nextPixelHeight: number; _pixelWidth: number; _height: number; _element: HTMLCanvasElement; _executeListener(fn?: () => void): void; _resetPixelRatio(): void };
    const cv = Object.values(pane)
      .flatMap((w) => (w && typeof w === "object" ? [w, ...Object.values(w as object)] : []))
      .find((v) => v && typeof v === "object" && "_resetPixelRatio" in v) as Cv;
    const want = cv._pixelHeight + 40;
    // A redraw is already waiting when the browser reports the new size (as during a border drag).
    cv._executeListener();
    cv._nextPixelWidth = cv._pixelWidth;
    cv._nextPixelHeight = want;
    cv._resetPixelRatio();
    await new Promise((r) => setTimeout(r, 300));
    return { want, got: cv._pixelHeight, canvas: cv._element.height, waiting: cv._requestAnimationId };
  });
  // Without the fix the new size is dropped and the canvas never draws again.
  expect(result.got).toBe(result.want);
  expect(result.canvas).toBe(result.want);
  expect(result.waiting).toBe(-1);
});

test.describe("touch", () => {
  test.use({ hasTouch: true });
  test("holding a finger on the open search over a panel border never grabs the border underneath", async ({ page }) => {
    await open(page);
    // Where the second panel's border is, on screen.
    const y = await page.evaluate(() => {
      const ch = (window as unknown as { __lbChart: { _drawPanes: { getContainer(): HTMLElement }[] } }).__lbChart;
      return ch._drawPanes[1].getContainer().getBoundingClientRect().top;
    });
    await page.getByRole("button", { name: "RELIANCE NSE, change stock" }).click();
    const dialog = page.getByRole("dialog", { name: "Search stocks" });
    await expect(dialog).toBeVisible();
    const box = (await dialog.boundingBox())!;
    expect(y).toBeGreaterThan(box.y);
    expect(y).toBeLessThan(box.y + box.height);
    // The search is what's under the finger, not the chart.
    expect(await page.evaluate(([x, yy]) => Boolean(document.elementFromPoint(x, yy)?.closest('[role="dialog"]')), [box.x + box.width / 2, y])).toBe(true);
    const cdp = await page.context().newCDPSession(page);
    const at = [{ x: box.x + box.width / 2, y }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at });
    await page.waitForTimeout(200);
    await expect(page.locator(".ct-divider-pick")).toBeHidden();
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  });
});

test("LuxSuper can be turned on and is remembered", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("checkbox", { name: /LuxSuper/ }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").panels?.aura)).toBe(true);
  await page.keyboard.press("Escape");
  await page.screenshot({ path: "test-results/luxaura.png" });
});

test("Tight pivots and Tightness: off at first, settings remembered, own inputs worked out by the server", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  const prefs = () => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}"));
  await page.getByRole("button", { name: "Indicators" }).click();
  const lines = page.getByRole("checkbox", { name: /Tight pivots/ });
  await expect(lines).not.toBeChecked();
  await lines.click();
  await page.getByRole("checkbox", { name: /Tightness/ }).click();
  await expect.poll(async () => (await prefs()).panels).toMatchObject({ tp: true, tight: true });

  await page.getByRole("button", { name: "Tight pivots settings" }).click();
  const sheet = page.getByRole("dialog", { name: "Tight pivots" });
  await expect(sheet.getByRole("radio", { name: "3", exact: true })).toHaveAttribute("aria-checked", "true");
  await sheet.getByRole("radio", { name: "5", exact: true }).click();
  await sheet.getByRole("radio", { name: "Dashed" }).click();
  await sheet.getByRole("checkbox", { name: "Show the price" }).check();
  const asked = page.waitForResponse((r) => r.url().includes("/ask") && (r.request().postData() ?? "").includes("tightFor"));
  await sheet.getByLabel("Tightness at or below").fill("900");
  await sheet.getByLabel("Tightness at or below").press("Enter");
  await expect(sheet.getByLabel("Tightness at or below")).toHaveValue("50"); // kept in range
  expect(await (await asked).text()).toContain('"ok":true');
  await expect.poll(async () => (await prefs()).tightIn).toMatchObject({ show: 5, dash: "dashed", price: true, level: 50 });
  await sheet.getByRole("button", { name: "Reset inputs" }).click();
  await expect(sheet.getByLabel("Tightness at or below")).toHaveValue("15");
  expect(errors).toEqual([]);
});

test("LuxSuper offset: 0 to 5, 1 by default, remembered", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("button", { name: "LuxSuper settings" }).click();
  const seg = page.getByRole("radiogroup", { name: "LuxSuper offset" });
  await expect(seg.getByRole("radio")).toHaveCount(6);
  await expect(seg.getByRole("radio", { name: "1" })).toHaveAttribute("aria-checked", "true");
  await seg.getByRole("radio", { name: "3" }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").boom?.auraOffset)).toBe(3);
});

test("Object tree: drag a layer under the candles and a panel up; the eye hides; saved for every stock", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); // every row in view, so it can be dragged
  await open(page);
  await page.getByRole("button", { name: "Object tree" }).click();
  const tree = page.getByRole("complementary", { name: "Object tree" });
  const row = (name: string | RegExp) => tree.locator(".ot-row", { hasText: name });
  const prefs = () => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}"));
  const dragTo = async (from: string | RegExp, to: string | RegExp, below: boolean) => {
    const a = (await row(from).boundingBox())!;
    const b = (await row(to).boundingBox())!;
    await page.mouse.move(a.x + 30, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + 30, b.y + (below ? b.height - 3 : 3), { steps: 8 });
    await page.mouse.up();
  };
  // LuxBoom under the candles.
  await dragTo("LuxBoom", "RELIANCE", true);
  await expect.poll(async () => (await prefs()).layers?.slice(-1)[0]).toBe("LUXBOOM");
  // LuxVol's panel to just below the price panel.
  await dragTo("LuxVol", /LuxRS/, false);
  await expect.poll(async () => (await prefs()).paneOrder?.slice(0, 2)).toEqual(["candle_pane", "lux_vol"]);
  // The eye hides an indicator, and its row stays (greyed).
  await tree.getByRole("button", { name: "Hide LuxBoom V5.02" }).click();
  await expect.poll(async () => (await prefs()).panels?.boom).toBe(false);
  await expect(row("LuxBoom")).toHaveAttribute("data-off", "true");
  // Another stock: the same order.
  // Another stock: the panel stays open, in the same order.
  await page.goto("/chart/NSE/TCS");
  await expect(row("TCS")).toBeVisible();
  const labels = await tree.locator(".ot-row").allTextContents();
  expect(labels.findIndex((t) => t.includes("LuxBoom"))).toBeGreaterThan(labels.findIndex((t) => t.includes("TCS")));
  expect(labels.findIndex((t) => t.includes("LuxVol"))).toBeLessThan(labels.findIndex((t) => t.includes("LuxRS")));
  await page.screenshot({ path: "test-results/object-tree.png" });
});

test("LuxSuper gradient fill: off by default, switched on and remembered", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("button", { name: "LuxSuper settings" }).click();
  const box = page.getByRole("checkbox", { name: "Gradient fill" });
  await expect(box).not.toBeChecked();
  await box.check();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").boom?.auraGradient)).toBe(true);
  await expect(page.getByText("Gradient colour (bottom, when Gradient is on)")).toBeVisible();
});

test("Markets: dotted current-price line and a countdown to the next candle; stocks have no countdown", async ({ page }) => {
  await open(page);
  await expect(page.locator(".ct-countdown")).toHaveCount(0);
  await page.goto("/chart/MKT/BTC?tf=15");
  await expect(chart(page).locator("canvas").first()).toBeVisible();
  const cd = page.locator(".ct-countdown");
  await expect(cd).toBeVisible({ timeout: 20_000 });
  await expect(cd).toHaveText(/^[\d,.]+\n\d{2}:\d{2}$/);
  await expect(page.locator(".ct-loading")).toHaveCount(0);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/countdown.png" });
});

test("drawings like TradingView: Shift makes the brush straight, a click near a thin line picks it, the bar sets width / style, clones and stays on screen", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("lb_db_pos", JSON.stringify({ x: 0.97, y: 0.97 })));
  await open(page);
  const drawings = () => page.evaluate(() => JSON.parse(localStorage.getItem("lb_drawings:NSE:RELIANCE") ?? "[]"));
  const box = (await chart(page).boundingBox())!;
  const P = (fx: number, fy: number) => [box.x + box.width * fx, box.y + box.height * fy] as const;
  const bar = page.getByRole("toolbar", { name: "Drawing style" });

  // Brush with Shift: a level straight line, however the hand wobbles.
  await page.waitForTimeout(600);
  await anyTool(page, "Brush");
  await page.keyboard.down("Shift");
  await page.mouse.move(...P(0.2, 0.4));
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.4 + 6, { steps: 5 });
  await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.4 + 9, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect.poll(async () => (await drawings()).length).toBe(1);
  const path: number[] = (await drawings())[0].path;
  const prices = path.filter((_, k) => k % 2 === 1);
  expect(prices.length).toBe(2);
  expect(prices[0]).toBe(prices[1]);

  // The bar never leaves the chart, even from a place saved at the far corner.
  await expect(bar).toBeVisible();
  const bb = (await bar.boundingBox())!;
  expect(bb.x + bb.width).toBeLessThanOrEqual(box.x + box.width + 1);
  expect(bb.y + bb.height).toBeLessThanOrEqual(box.y + box.height + 1);

  // Cross cursor: a click 4 px off the stroke still picks it.
  await page.getByRole("button", { name: "Cursor: Cross" }).click();
  await page.mouse.click(...P(0.7, 0.7));
  await expect(bar).toBeHidden();
  // (Two clicks within half a second count as a double-click in KLineCharts, even far apart.)
  await page.waitForTimeout(600);
  await page.mouse.click(box.x + box.width * 0.33, box.y + box.height * 0.4 + 4);
  await expect(bar).toBeVisible();

  // Width 3 px and dashed, saved with the drawing.
  await bar.getByRole("button", { name: "Line width" }).click();
  await bar.getByRole("menuitemradio", { name: "3px" }).click();
  await bar.getByRole("button", { name: "Line style" }).click();
  await bar.getByRole("menuitemradio", { name: "Dashed line" }).click();
  await expect.poll(async () => (await drawings())[0].style).toMatchObject({ width: 3, dash: "dashed" });

  // Clone: a second drawing of the same shape, placed beside the first (not on top of it).
  await bar.getByRole("button", { name: "Clone drawing" }).click();
  await expect.poll(async () => (await drawings()).length).toBe(2);
  const [a, b] = await drawings();
  expect(b.path.filter((_: number, k: number) => k % 2 === 0)).toEqual(a.path.filter((_: number, k: number) => k % 2 === 0));
  expect(b.path[1] !== a.path[1] || b.points[0].t !== a.points[0].t).toBe(true);
  expect(b.style).toMatchObject({ width: 3, dash: "dashed" });
});

test("favourites bar: drag a tool sideways to change its place", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("lb_fav_tools", JSON.stringify(["segment", "rect", "lbBrush"])));
  await open(page);
  const bar = page.getByRole("toolbar", { name: "Favourite tools" });
  const labels = () => bar.locator("[data-fav]").evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.fav));
  await expect.poll(labels).toEqual(["segment", "rect", "lbBrush"]);
  const a = (await bar.locator('[data-fav="segment"]').boundingBox())!;
  const c = (await bar.locator('[data-fav="lbBrush"]').boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(c.x + c.width - 2, c.y + c.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect.poll(labels).toEqual(["rect", "lbBrush", "segment"]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("lb_fav_tools") ?? "[]"))).toEqual(["rect", "lbBrush", "segment"]);
  // The drag didn't pick the tool.
  await expect(bar.locator('[data-fav="segment"]')).toHaveAttribute("aria-pressed", "false");
});

test("header menus open above the favourites bar, and the floating bar last touched is in front", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("lb_fav_tools", JSON.stringify(["segment", "rect", "lbBrush"]));
    localStorage.setItem("lb_fav_pos", JSON.stringify({ x: 0.95, y: 0 }));
  });
  await open(page);
  const bar = page.getByRole("toolbar", { name: "Favourite tools" });
  const at = (await bar.boundingBox())!;
  await page.getByRole("button", { name: "Indicators" }).click();
  const menu = page.locator(".ct-ind");
  const m = (await menu.boundingBox())!;
  // A point both cover: it belongs to the menu.
  const x = (Math.max(at.x, m.x) + Math.min(at.x + at.width, m.x + m.width)) / 2;
  const y = (Math.max(at.y, m.y) + Math.min(at.y + at.height, m.y + m.height)) / 2;
  expect(x > at.x && x < at.x + at.width && y > at.y && y < at.y + at.height).toBe(true);
  expect(await page.evaluate(([px, py]) => !!document.elementFromPoint(px, py)?.closest(".ct-ind"), [x, y])).toBe(true);
  await page.keyboard.press("Escape");
  await bar.locator(".ct-favgrip").click();
  await expect(bar).toHaveAttribute("data-front", "");
  await page.locator(".ct-chart").first().click({ position: { x: 100, y: 300 } });
  await expect(bar).not.toHaveAttribute("data-front");
});

test("candle colours: body, borders and wick in Chart settings; LuxBoom's colours while it is on", async ({ page }) => {
  await open(page);
  await more(page, "Chart settings");
  const dialog = page.getByRole("dialog", { name: "Chart settings" });
  // LuxBoom is on by default: LuxBoom colours the candles, the settings stay editable.
  await expect(dialog.getByText("LuxBoom is on, so it colours the candles for now")).toBeVisible();
  await expect(dialog.getByRole("checkbox", { name: "Wick" })).toBeEnabled();
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}");
    localStorage.setItem("lb_chart_prefs", JSON.stringify({ ...p, panels: { ...(p.panels ?? {}), boom: false } }));
  });
  await page.reload();
  await more(page, "Chart settings");
  await dialog.getByRole("checkbox", { name: "Wick" }).click();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").candles?.wick?.on))
    .toBe(false);
  await dialog.getByRole("button", { name: "Reset candle colours" }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").candles)).toBeUndefined();
});

test("earnings: E markers on by default, switched off in Chart settings and remembered", async ({ page }) => {
  await open(page);
  await more(page, "Chart settings");
  const box = page.getByRole("dialog", { name: "Chart settings" }).getByRole("checkbox", { name: /Earnings/ });
  await expect(box).toBeChecked();
  await box.click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("lb_chart_prefs") ?? "{}").earnings)).toBe(false);
  await page.reload();
  await more(page, "Chart settings");
  await expect(page.getByRole("dialog", { name: "Chart settings" }).getByRole("checkbox", { name: /Earnings/ })).not.toBeChecked();
});

test("Object tree → Drawings: this stock's drawings, hide one (saved), delete one", async ({ page }) => {
  await open(page);
  const drawings = () => page.evaluate(() => JSON.parse(localStorage.getItem("lb_drawings:NSE:RELIANCE") ?? "[]"));
  const box = (await chart(page).boundingBox())!;
  const drag = async (fx0: number, fy0: number, fx1: number, fy1: number) => {
    await page.waitForTimeout(600);
    await page.mouse.move(box.x + box.width * fx0, box.y + box.height * fy0);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * fx1, box.y + box.height * fy1, { steps: 8 });
    await page.mouse.up();
  };
  await expect(page.getByRole("button", { name: "Rectangle" })).toBeEnabled();
  await page.getByRole("button", { name: "Rectangle" }).click();
  await drag(0.3, 0.2, 0.45, 0.35);
  await page.getByRole("button", { name: "Trend line" }).click();
  await drag(0.2, 0.5, 0.5, 0.3);
  await expect.poll(async () => (await drawings()).length).toBe(2);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Object tree" }).click();
  const tree = page.getByRole("complementary", { name: "Object tree" });
  await tree.getByRole("tab", { name: "Drawings (2)" }).click();
  // Newest on top.
  await expect(tree.locator(".ot-row .ot-label")).toHaveText(["Trend line", "Rectangle"]);
  await tree.getByRole("button", { name: "Hide Rectangle" }).click();
  await expect.poll(async () => (await drawings()).find((d: { name: string }) => d.name === "rect")?.hidden).toBe(true);
  await tree.getByRole("button", { name: "Delete Trend line" }).click();
  await expect.poll(async () => (await drawings()).length).toBe(1);
  await expect(tree.getByRole("tab", { name: "Drawings (1)" })).toBeVisible();
});

test("split view: the other side loads on hover and shows a spinner until its chart is drawn", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await open(page);
  await page.getByRole("toolbar", { name: "Chart toolbar" }).getByRole("button", { name: /^More/ }).click();
  const btn = page.getByRole("menuitem", { name: "Split view" });
  await btn.hover();
  const other = page.locator(".ct-other");
  await expect(other).toHaveAttribute("data-warm", "");
  await btn.click();
  await expect(other).not.toHaveAttribute("data-warm", "");
  await expect(other.locator("iframe")).toBeVisible();
  await expect(other.locator(".ct-loading")).toHaveCount(0, { timeout: 15_000 });
  // The same indicators on both sides, and a change on one side shows on the other.
  const otherChart = page.frameLocator(".ct-other iframe").getByTestId("chart");
  await expect(otherChart).toHaveAttribute("aria-label", /with LuxBoom, LuxRS, LuxVol$/);
  await page.getByRole("button", { name: "Indicators" }).click();
  await page.getByRole("checkbox", { name: /LuxVol/ }).click();
  await page.keyboard.press("Escape");
  await expect(otherChart).toHaveAttribute("aria-label", /with LuxBoom, LuxRS$/);
    // Click the other side, then its timeframe at the top: it changes, this side stays daily.
  const tfs = page.getByRole("radiogroup", { name: "Timeframe" });
  await other.locator("iframe").click({ position: { x: 200, y: 200 } });
  await expect(other).toHaveAttribute("data-active", "");
  await expect(tfs.getByRole("radio", { name: "W", exact: true })).toHaveAttribute("aria-checked", "true");
  await tfs.getByRole("radio", { name: "M", exact: true }).click();
  await expect(other.locator("iframe")).toHaveAttribute("src", /tf=M/);
  await page.locator(".ct-stage").click({ position: { x: 200, y: 200 } });
  await expect(tfs.getByRole("radio", { name: "D", exact: true })).toHaveAttribute("aria-checked", "true");
  await more(page, "One chart");
});

test("alerts: create on the stock, see it in the panel, pause and delete it", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await open(page);
  await page.getByRole("button", { name: "Create alert" }).click();
  const dialog = page.getByRole("dialog", { name: /Create alert on RELIANCE/ });
  await dialog.getByRole("spinbutton", { name: "Value" }).fill("1000");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Alerts", exact: true }).click();
  const panel = page.getByRole("complementary", { name: "Alerts" });
  await expect(panel.getByText("Alerts (1/50)")).toBeVisible();
  const item = panel.locator(".al-item").first();
  await expect(item).toContainText("RELIANCE");
  await item.getByRole("button", { name: /^Pause / }).click();
  await expect(panel.getByText("Alerts (0/50)")).toBeVisible();
  await expect(item).toContainText("Paused");
  await item.getByRole("button", { name: /^Delete / }).click();
  await expect(panel.locator(".al-item")).toHaveCount(0);
});

test("alerts: a horizontal line offers an alert on its price", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await open(page);
  await page.evaluate(() => localStorage.removeItem("lb_demo_alerts"));
  await page.getByRole("button", { name: "Horizontal line" }).click();
  await clickAt(page, 0.5, 0.3);
  const add = page.getByRole("button", { name: "Add alert on drawing" });
  if (!(await add.isVisible())) await clickAt(page, 0.5, 0.3);
  await add.click();
  const dialog = page.getByRole("dialog", { name: /Create alert/ });
  await expect(dialog.getByLabel("Compared with")).toHaveValue("value");
  await expect(dialog.getByRole("spinbutton", { name: "Value" })).not.toHaveValue("");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page.getByText("Alert created").first()).toBeVisible();
});

test("save: off with a tick until something changes, then saves", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await open(page);
  const dots = page.getByRole("toolbar", { name: "Chart toolbar" }).getByRole("button", { name: /^More/ });
  await expect(dots).toHaveAccessibleName("More");
  await dots.click();
  const saved = page.getByRole("menuitem", { name: "Saved", exact: true });
  await expect(saved).toBeDisabled();
  await page.keyboard.press("Escape");
  await pickType(page, "Volume candles");
  await expect(dots).toHaveAccessibleName("More: changes not saved");
  await dots.click();
  await page.getByRole("menuitem", { name: "Save", exact: true }).click();
  await expect(saved).toBeDisabled();
  await expect(dots).toHaveAccessibleName("More");
  await page.keyboard.press("Escape");
  // Back to the first chart type: a change again.
  await pickType(page, "Candles");
  await expect(dots).toHaveAccessibleName("More: changes not saved");
});

test("the left bar shows six tools; the ••• panel has all of them, found by name, and a star keeps one in the bar", async ({ page }) => {
  await open(page);
  const tools = page.getByRole("navigation", { name: "Drawing tools" });
  await expect(tools.locator("[draggable]")).toHaveCount(6);
  await tools.getByRole("button", { name: "All drawing tools" }).click();
  const panel = page.getByRole("dialog", { name: "All drawing tools" });
  await expect(panel.locator(".ct-all-pick")).toHaveCount(19);
  await panel.getByRole("searchbox").fill("vwap");
  await expect(panel.locator(".ct-all-pick")).toHaveCount(1);
  await panel.getByRole("button", { name: "Keep Anchored VWAP in the left bar" }).click();
  await expect(tools.getByRole("button", { name: "Anchored VWAP" })).toBeVisible();
  await panel.getByRole("searchbox").fill("");
  await panel.getByRole("button", { name: "Keep Text in the left bar" }).click();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await page.reload();
  await expect(tools.getByRole("button", { name: "Anchored VWAP" })).toBeVisible();
  await expect(tools.getByRole("button", { name: "Text", exact: true })).toHaveCount(0);
});

test("a member's own tool order: their first six tools stay in the left bar, and saved indicators are kept", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("lb_tool_order")) return;
    localStorage.setItem("lb_tool_order", JSON.stringify(["lbBrush", "lbAvwap", "circle"]));
    localStorage.setItem("lb_chart_prefs", JSON.stringify({ panels: { boom: true, rs: true, vol: true } }));
  });
  await open(page);
  const labels = await page.locator(".ct-tools [draggable]").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  expect(labels).toEqual(["Brush", "Anchored VWAP", "Circle", "Trend line", "Horizontal line", "Rectangle"]);
  // Saved before the calmer chart: the Deviation channel stays on.
  await expect(chart(page)).toHaveAttribute("aria-label", "RELIANCE daily chart with LuxBoom, LuxRS, LuxVol, Deviation channel");
});

test("tablets: every button of the top bar is on the screen, the rest in •••", async ({ page }) => {
  for (const [width, path] of [[820, "/chart/NSE/RELIANCE"], [740, "/chart/NSE/RELIANCE"], [1024, "/chart/NSE/RELIANCE"]] as const) {
    await page.setViewportSize({ width, height: 1100 });
    await open(page, path);
    for (const b of await page.locator(".ct-actions .tb-btn:visible").all()) {
      const r = (await b.boundingBox())!;
      expect(r.x + r.width, `${await b.getAttribute("aria-label")} at ${width}`).toBeLessThanOrEqual(width);
    }
  }
  await page.setViewportSize({ width: 820, height: 1100 });
  await page.getByRole("button", { name: "More", exact: true }).click();
  const menu = page.getByRole("menu", { name: "More" });
  for (const name of ["Create alert", "Replay", "Copy image", "Download image", "Save to Model Book", "Full screen", "Undo", "Redo", "Chart settings"]) await expect(menu.getByRole("menuitem", { name })).toBeVisible();
});
