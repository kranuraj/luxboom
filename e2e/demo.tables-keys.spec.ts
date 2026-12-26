import { expect, test, type Page } from "@playwright/test";

const phone = (page: Page) => (page.viewportSize()?.width ?? 0) < 760;

test("Themes: no table scrolls sideways, and every reading of a stock is in view", async ({ page }) => {
  for (const width of phone(page) ? [360, 390] : [760, 800, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/?tab=themes");
    await page.locator(".theme-row").first().click();
    const box = page.locator(".theme-stocks-scroll").first();
    await expect(box).toBeVisible();
    const over = (sel: string) => page.locator(sel).evaluateAll((els) => els.filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1).map((e) => `${e.className} ${e.scrollWidth}/${e.clientWidth}`));
    expect(await over(".theme-stocks-scroll, .theme-table"), `${width}`).toEqual([]);
    const row = box.getByRole("row").nth(1);
    await expect(row.getByRole("cell")).toHaveCount(7);
    const out = await row.evaluate((tr) => {
      const r = tr.closest(".theme-stocks-scroll")!.getBoundingClientRect();
      return [...tr.querySelectorAll(".theme-symbol, .c-move, .stock-fit-box, .ema, .c-rsi, .c-above > span")].filter((e) => {
        const b = e.getBoundingClientRect();
        return !b.width || b.left < r.left || b.right > r.right + 1;
      }).length;
    });
    expect(out, `${width}`).toBe(0);
    for (const name of ["Setups", "Early", "Timeline"]) {
      await page.locator("main button").filter({ hasText: new RegExp(`^${name}`) }).first().click();
      const drawer = page.locator('.drawer-panel:visible').filter({ has: page.locator(".theme-stocks-scroll, .timeline-scroll") }).first();
      await expect(drawer).toBeVisible();
      expect(await over(".theme-stocks-scroll, .timeline-scroll"), `${name} ${width}`).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
    }
  }
});

test("chart: one letter picks a drawing tool, and again puts it down; typing in a box doesn't", async ({ page }) => {
  test.skip(phone(page), "keyboards");
  await page.goto("/chart/NSE/HAL");
  const status = page.getByRole("status").filter({ hasText: /\S/ });
  const tool = (name: string) => page.getByRole("button", { name, exact: true }).first();
  await expect(tool("Rectangle")).toBeEnabled({ timeout: 30_000 });
  for (const [key, name] of [["l", "Trend line"], ["h", "Horizontal line"], ["R", "Rectangle"]] as const) {
    if (key === "R") await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "R", bubbles: true }))); // caps lock
    else await page.keyboard.press(key);
    await expect(tool(name)).toHaveAttribute("aria-pressed", "true");
    await expect(tool(name)).toHaveAttribute("aria-keyshortcuts", key.toUpperCase());
  }
  await page.keyboard.press("r");
  await expect(tool("Rectangle")).toHaveAttribute("aria-pressed", "false");
  // Tools that sit behind "All drawing tools" by default.
  for (const [key, name] of [["o", "Circle"], ["b", "Brush"]] as const) {
    await page.keyboard.press(key);
    await expect(status.filter({ hasText: name }).first()).toBeVisible();
  }
  await page.keyboard.press("Escape");
  // Ctrl + a letter stays the browser's; and words typed in a search box are only words.
  await page.keyboard.press("Control+b");
  await page.getByRole("button", { name: "All drawing tools" }).click();
  const search = page.getByRole("searchbox").or(page.getByPlaceholder(/search/i)).first();
  await search.fill("");
  await search.pressSequentially("rhl");
  await expect(search).toHaveValue("rhl");
  for (const name of ["Trend line", "Horizontal line", "Rectangle"]) await expect(page.locator(`.ct-tool[aria-label="${name}"]`)).toHaveAttribute("aria-pressed", "false");
});

test("chart: a selected drawing leaves no box or words on the price and time scales", async ({ page }) => {
  test.skip(phone(page), "drawn with a mouse");
  await page.goto("/chart/NSE/HAL");
  await expect(page.getByRole("button", { name: "Rectangle", exact: true }).first()).toBeEnabled({ timeout: 30_000 });
  let n = 0;
  for (const key of ["l", "r", "o", "b"]) {
    await page.waitForTimeout(600); // so the next press isn't taken as a double click
    await page.keyboard.press(key);
    const x = 320 + n++ * 90;
    await page.mouse.move(x, 260);
    await page.mouse.down();
    await page.mouse.move(x + 70, 340, { steps: 6 });
    await page.mouse.up();
  }
  await page.keyboard.press("Escape");
  type Overlay = { name: string; needDefaultXAxisFigure: boolean; needDefaultYAxisFigure: boolean };
  type C = { _chartStore: { getOverlayStore(): { _instances: Map<string, Overlay[]> } } };
  const marks = () => page.evaluate(() => [...(window as unknown as { __lbChart: C }).__lbChart._chartStore.getOverlayStore()._instances.values()].flat().map((o) => [o.name, o.needDefaultXAxisFigure || o.needDefaultYAxisFigure] as const));
  await expect.poll(async () => (await marks()).map(([name]) => name)).toEqual(expect.arrayContaining(["segment", "rect", "circle", "lbBrush"]));
  expect((await marks()).filter(([, on]) => on)).toEqual([]);
});
