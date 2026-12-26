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
  await bar(page).getByRole("button", { name: "Alignment" }).click();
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
