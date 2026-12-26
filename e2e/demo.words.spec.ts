import { expect, test, type Page } from "@playwright/test";

// Words on drawings, the text chip, and a horizontal line's name and price tag.
const KEY = "lb_drawings:NSE:HAL";
type Saved = { name: string; text?: string; style?: Record<string, unknown> };
const saved = (page: Page): Promise<Saved[]> => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "[]"), KEY);
type C = {
  getDataList(): { timestamp: number }[];
  convertToPixel(p: object, o: object): { x: number; y: number };
  getDom(): HTMLElement;
};
const at = (page: Page, back: number, value: number) =>
  page.evaluate(([b, v]) => {
    const ch = (window as unknown as { __lbChart: C }).__lbChart;
    const d = ch.getDataList();
    const r = ch.getDom().getBoundingClientRect();
    const q = ch.convertToPixel({ timestamp: d[d.length - b].timestamp, value: v }, { paneId: "candle_pane", absolute: true });
    return { x: r.left + q.x, y: r.top + q.y };
  }, [back, value] as const);
const ready = async (page: Page) => {
  await page.waitForFunction(() => Boolean((window as unknown as { __lbChart?: C }).__lbChart?.getDataList().length));
  await page.waitForTimeout(800);
};
/** The chart with these drawings already on it. */
async function open(page: Page, list: (t: (back: number) => number) => object[]) {
  await page.goto("/chart/NSE/HAL");
  await ready(page);
  const times = await page.evaluate(() => (window as unknown as { __lbChart: C }).__lbChart.getDataList().map((d) => d.timestamp));
  await page.goto("/help");
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(list((b) => times[times.length - b]))] as const);
  await page.goto("/chart/NSE/HAL");
  await ready(page);
}
const line = { color: "#2962ff", width: 2, dash: "solid" };
const editor = (page: Page) => page.getByRole("textbox", { name: "Text on the chart" });
const bar = (page: Page) => page.getByRole("toolbar", { name: "Drawing style" });

test("a horizontal line gets a name, a place for it, and its price tag on or off", async ({ page }) => {
  await open(page, (t) => [{ name: "horizontalStraightLine", points: [{ t: t(10), v: 1655 }], style: line }]);
  const p = await at(page, 12, 1655);
  await page.mouse.click(p.x, p.y);
  await bar(page).getByRole("button", { name: "Add text" }).click();
  await editor(page).fill("Resistance");
  await editor(page).press("Control+Enter");
  await expect.poll(async () => (await saved(page))[0].text).toBe("Resistance");
  await bar(page).getByRole("button", { name: "Text", exact: true }).click();
  await page.getByRole("radio", { name: "On the line, left" }).click();
  await expect.poll(async () => (await saved(page))[0].style).toMatchObject({ align: "left", valign: "middle" });
  await page.keyboard.press("Escape");
  const tag = bar(page).getByRole("button", { name: "Price tag on the scale" });
  await expect(tag).toHaveAttribute("aria-pressed", "true");
  await tag.click();
  await expect(tag).toHaveAttribute("aria-pressed", "false");
  await expect.poll(async () => (await saved(page))[0].style?.tag).toBe(false);
  await page.reload();
  await ready(page);
  expect((await saved(page))[0]).toMatchObject({ text: "Resistance", style: { tag: false, align: "left", valign: "middle" } });
  // Taken off again, the line stays.
  await page.mouse.click(p.x, p.y);
  await bar(page).getByRole("button", { name: "Text", exact: true }).click();
  await page.getByRole("button", { name: "Remove text" }).click();
  await expect.poll(async () => (await saved(page)).map((d) => [d.name, d.text])).toEqual([["horizontalStraightLine", undefined]]);
});

test("words go inside a rectangle; cleared, the rectangle stays", async ({ page }) => {
  await open(page, (t) => [{ name: "rect", points: [{ t: t(18), v: 1690 }, { t: t(6), v: 1640 }], style: { ...line, width: 1, fill: "#2962ff33", fillOn: true, lineOn: true } }]);
  const p = await at(page, 12, 1665);
  await page.mouse.click(p.x, p.y);
  await bar(page).getByRole("button", { name: "Add text" }).click();
  await expect(editor(page)).toBeFocused();
  await editor(page).fill("Supply zone");
  await editor(page).press("Control+Enter");
  await expect.poll(async () => (await saved(page))[0].text).toBe("Supply zone");
  await bar(page).getByRole("button", { name: "Text", exact: true }).click();
  await page.getByRole("button", { name: "Edit text" }).click();
  await expect(editor(page)).toHaveValue("Supply zone");
  await editor(page).fill("");
  await editor(page).press("Control+Enter");
  await expect.poll(async () => (await saved(page)).map((d) => [d.name, d.text])).toEqual([["rect", undefined]]);
});

test("a text becomes a chip: one-tap looks, border, alignment and wrapping by its handle", async ({ page }) => {
  await open(page, (t) => [{ name: "lbText", points: [{ t: t(18), v: 1680 }], text: "Watch how it behaves", style: { ...line, width: 1, size: 14 } }]);
  const p = await at(page, 18, 1680);
  await page.mouse.click(p.x + 20, p.y + 9);
  const style = async () => (await saved(page))[0].style;
  await bar(page).getByRole("button", { name: "Chip look" }).click();
  await page.getByRole("button", { name: "Amber" }).click();
  await expect.poll(style).toMatchObject({ color: "#131722", fill: "#ffb74d", fillOn: true });
  await page.getByRole("switch", { name: "Border" }).click();
  await expect.poll(style).toMatchObject({ borderOn: true });
  await page.keyboard.press("Escape");
  await bar(page).getByRole("button", { name: "Text options" }).click();
  await page.getByRole("radio", { name: "Centre" }).click();
  await page.getByRole("switch", { name: "Wrap long lines" }).click();
  await expect.poll(style).toMatchObject({ align: "center", wrap: 180 });
  await page.keyboard.press("Escape");
  // The handle: 2 px past the chip's right edge, half way down its one line (18 px).
  const x = p.x + 2 + 180 + 9 + 2;
  await page.mouse.move(x, p.y + 9);
  await page.mouse.down();
  await page.mouse.move(x - 90, p.y + 9, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => Number((await style())?.wrap)).toBeLessThan(100);
  await expect.poll(async () => (await saved(page))[0].text).toBe("Watch how it behaves");
});

type Point = { t: number; v: number };
const channel = async (page: Page) => (await saved(page))[0] as Saved & { points: Point[] };
/** Whether the channel's own blue shows at a place on the price panel. */
const blueNear = (page: Page, p: { x: number; y: number }) =>
  page.evaluate(({ x, y }) => {
    for (const c of document.querySelectorAll<HTMLCanvasElement>(".ct-chart canvas")) {
      const r = c.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      const k = c.width / r.width;
      const d = c.getContext("2d")!.getImageData((x - r.left - 3) * k, (y - r.top - 6) * k, 6 * k, 12 * k).data;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && Math.abs(d[i] - 0x29) < 12 && Math.abs(d[i + 1] - 0x62) < 12 && d[i + 2] > 240) return true;
    }
    return false;
  }, p);

test("a channel is drawn with three clicks, stops where it was drawn, and can be run on to the right", async ({ page }) => {
  await page.goto("/chart/NSE/HAL");
  await ready(page);
  await page.getByRole("button", { name: "All drawing tools" }).click();
  await page.getByRole("button", { name: "Parallel channel" }).first().click();
  const [a, b, w] = [await at(page, 50, 1780), await at(page, 30, 1820), await at(page, 34, 1880)];
  for (const p of [a, b, w]) {
    await page.mouse.move(p.x, p.y, { steps: 4 });
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(550); // sooner, the chart takes it for a double click
  }
  await expect.poll(async () => (await saved(page)).length).toBe(1);
  const [p0, p1, p2] = (await channel(page)).points;
  expect(p2.t).toBe(p0.t); // the width is kept straight above the first point
  expect(p1.v - p0.v).toBeGreaterThan(35);
  expect(p2.v - p0.v).toBeGreaterThan(60);
  expect(p2.v - p0.v).toBeLessThan(75);

  // Ten bars on, the first line would be at 1,840: nothing there until it's extended.
  const on = await at(page, 20, 1840);
  await page.mouse.move(a.x, a.y - 150);
  expect(await blueNear(page, await at(page, 40, 1800))).toBe(true);
  expect(await blueNear(page, on)).toBe(false);
  await bar(page).getByRole("button", { name: "Channel lines" }).click();
  const card = page.getByRole("dialog", { name: "Channel lines" });
  await expect(card.getByRole("switch", { name: "Middle line" })).toHaveAttribute("aria-checked", "true");
  await expect(card.getByRole("switch", { name: "Fill" })).toHaveAttribute("aria-checked", "true");
  await card.getByRole("switch", { name: "Extend right" }).click();
  await card.getByRole("switch", { name: "Middle line" }).click();
  await card.getByRole("switch", { name: "Quarter lines" }).click();
  await expect.poll(async () => (await saved(page))[0].style).toMatchObject({ extR: true, mid: false, quarters: true });
  await page.keyboard.press("Escape");
  await expect.poll(() => blueNear(page, on)).toBe(true);
});

test("a channel's handles: a middle changes only the width, an end the slope and length, inside moves it all", async ({ page }) => {
  await open(page, (t) => [{ name: "parallelStraightLine", points: [{ t: t(50), v: 1780 }, { t: t(30), v: 1820 }, { t: t(50), v: 1850 }], style: line }]);
  const before = await channel(page);
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 6 });
    await page.mouse.up();
  };
  const inside = await at(page, 44, 1815);
  await page.mouse.click(inside.x, inside.y);
  await expect(bar(page)).toBeVisible();
  // The upper line's middle, 30 higher.
  await drag(await at(page, 40, 1870), await at(page, 40, 1900));
  await expect.poll(async () => Math.round((await channel(page)).points[2].v)).toBeGreaterThan(1875);
  let now = await channel(page);
  expect(now.points.slice(0, 2)).toEqual(before.points.slice(0, 2));
  // The lower line's right end, five bars on and lower: the width stays.
  const width = now.points[2].v - now.points[0].v;
  await drag(await at(page, 30, 1820), await at(page, 25, 1790));
  await expect.poll(async () => (await channel(page)).points[1].t).toBeGreaterThan(before.points[1].t);
  now = await channel(page);
  expect(Math.abs(now.points[1].v - 1790)).toBeLessThan(3);
  expect(now.points[0]).toEqual(before.points[0]);
  expect(Math.abs(now.points[2].v - now.points[0].v - width)).toBeLessThan(1);
  // Inside: everything moves together.
  await drag(await at(page, 44, 1800), await at(page, 41, 1780));
  await expect.poll(async () => (await channel(page)).points[0].t).toBeGreaterThan(before.points[0].t);
  const moved = (await channel(page)).points;
  expect(moved[2].t).toBe(moved[0].t);
  expect(Math.abs(moved[2].v - moved[0].v - width)).toBeLessThan(1);
});

test("typing ends with Enter, Done or Escape, and always keeps the words", async ({ page }) => {
  await page.goto("/chart/NSE/HAL");
  await ready(page);
  const p = await at(page, 25, 1880);
  await page.getByRole("navigation", { name: "Drawing tools" }).getByRole("button", { name: "Text", exact: true }).click();
  await page.mouse.click(p.x, p.y);
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type("Watch");
  await page.keyboard.press("Enter");
  await expect(editor(page)).toHaveCount(0);
  await expect.poll(async () => (await saved(page)).map((d) => d.text)).toEqual(["Watch"]);
  // Still selected: its bar offers the pencil, no double-click needed.
  for (const [more, end] of [["ed", "Done"], [" it", "Escape"]]) {
    await bar(page).getByRole("button", { name: "Edit text" }).click();
    await expect(editor(page)).toBeFocused();
    await page.keyboard.type(more);
    if (end === "Done") await page.getByRole("button", { name: "Done", exact: true }).click();
    else await page.keyboard.press("Escape");
    await expect(editor(page)).toHaveCount(0);
  }
  await expect.poll(async () => (await saved(page)).map((d) => d.text)).toEqual(["Watched it"]);
});
