import { expect, test, type Page } from "@playwright/test";

// Demo build: the Themes tab with its sample readings (the same on every load).

const themeRows = (page: Page) => page.getByRole("list", { name: /^Themes/ }).getByRole("listitem");
const themeNames = async (page: Page) =>
  (await page.locator(".theme-list .theme-name").allInnerTexts()).map((t) => t.split("\n")[0].trim());

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("tab", { name: "GD Breakout" })).toBeVisible();
});

test("Themes tab opens and lists themes with their readings", async ({ page }) => {
  await page.getByRole("tab", { name: "Themes" }).click();
  await expect(page.getByRole("tab", { name: "Themes" })).toHaveAttribute("aria-selected", "true");
  await expect(themeRows(page).first()).toBeVisible();
  expect(await themeRows(page).count()).toBeGreaterThanOrEqual(15);
  await expect(page.getByRole("group", { name: "Period" }).getByRole("button", { name: "1W" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/^Nifty 50/)).toBeVisible();
  // The signal filters belong to the stock tabs only.
  await expect(page.getByRole("searchbox", { name: "Search stocks" })).toHaveCount(0);
  await expect(page).toHaveURL(/tab=themes/);
});

test("period chips change the returns shown", async ({ page }) => {
  await page.getByRole("tab", { name: "Themes" }).click();
  const firstReturn = page.locator(".theme-list .theme-ret").first();
  const week = await firstReturn.innerText();
  await page.getByRole("group", { name: "Period" }).getByRole("button", { name: "3M" }).click();
  await expect(page.getByRole("group", { name: "Period" }).getByRole("button", { name: "3M" })).toHaveAttribute("aria-pressed", "true");
  await expect(firstReturn).not.toHaveText(week);
});

test("Rising and Move sorts reorder the themes", async ({ page }) => {
  await page.getByRole("tab", { name: "Themes" }).click();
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
  await page.getByRole("tab", { name: "Themes" }).click();
  const row = page.locator(".theme-row").first();
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  const panel = page.getByRole("region", { name: /stocks$/ }).first();
  const link = panel.getByRole("link").first();
  await expect(link).toHaveAttribute("href", /^https:\/\/www\.tradingview\.com\/chart\/\?symbol=NSE%3A/);
  await expect(link).toHaveAttribute("rel", /noopener/);
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "false");
});

test("?tab=themes opens the Themes tab directly", async ({ page }) => {
  await page.goto("/?tab=themes");
  await expect(page.getByRole("tab", { name: "Themes" })).toHaveAttribute("aria-selected", "true");
  await expect(themeRows(page).first()).toBeVisible();
});

test("arrow keys reach the Themes tab", async ({ page }) => {
  await page.getByRole("tab", { name: "GD Breakout" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Themes" })).toBeFocused();
  await expect(page.getByRole("tab", { name: "Themes" })).toHaveAttribute("aria-selected", "true");
});

test("the state explanations sit behind a States button", async ({ page }) => {
  await page.goto("/?tab=themes");
  const legend = page.getByRole("list", { name: "Theme states" });
  await expect(legend).toBeHidden();
  await page.getByText("States", { exact: true }).click();
  await expect(legend).toBeVisible();
  await expect(legend.getByText("Behind Nifty over the month, but gaining strength this week")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(legend).toBeHidden();
});
