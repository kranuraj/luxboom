import { expect, type Page, test } from "@playwright/test";
import { filters } from "./lists";

// Themes beside stocks, the Themes filter, a theme's stock list, and themes on the chart. Both sizes.
const tags = (page: Page) => page.locator(".row .stock-theme-tag");
const symbols = (page: Page) => page.locator("tbody .symbol");
const chip = (page: Page) => page.locator(".lt-panel .chip-menu, .lt-strip .chip-menu:not([inert])").filter({ hasText: /^Themes/ });
const panel = (page: Page) => page.locator(".theme-panel [role='dialog']");
const tagNames = async (page: Page) => (await tags(page).allInnerTexts()).map((t) => t.replace(/\s\+\d+$/, ""));

for (const tab of ["dot", "breakout", "rt", "rs"]) {
  test(`${tab}: a tag opens the theme's stocks, and Back returns to the same list`, async ({ page }) => {
    await page.goto(`/?tab=${tab}`);
    await expect(tags(page).first()).toBeVisible();
    const before = await symbols(page).allInnerTexts();
    const name = (await tagNames(page))[0];
    await tags(page).first().click();
    await expect(panel(page).getByRole("heading", { name })).toBeVisible();
    expect(await panel(page).locator(".tp-stocks li").count()).toBeGreaterThan(4);
    await expect(panel(page).locator("li[data-here]")).toHaveCount(1);
    expect(new URL(page.url()).pathname).toBe("/"); // the row's chart didn't open
    await panel(page).getByRole("button", { name: "Back" }).click();
    await expect(panel(page)).toHaveCount(0);
    expect(page.url()).not.toContain("theme=");
    expect(await symbols(page).allInnerTexts()).toEqual(before);
  });

  test(`${tab}: the Themes filter shows only a theme, or leaves it out, and is kept`, async ({ page }) => {
    await page.goto(`/?tab=${tab}`);
    await expect(tags(page).first()).toBeVisible();
    const all = await symbols(page).count();
    const name = (await tagNames(page))[0];
    await filters(page);
    await chip(page).click();
    const pop = page.getByRole("dialog", { name: "Filter by theme" });
    await pop.getByRole("button", { name, exact: true }).click();
    await expect.poll(() => symbols(page).count()).toBeLessThan(all);
    expect(new Set(await tagNames(page))).toEqual(new Set([name]));
    expect(await tags(page).count()).toBe(await symbols(page).count());
    const only = await symbols(page).count();
    await pop.getByRole("button", { name: `Leave out ${name}` }).click();
    await expect.poll(() => tagNames(page)).not.toContain(name);
    await expect(pop.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "false");
    expect(only).toBeGreaterThan(0);
    await page.keyboard.press("Escape");
    await expect(pop).toHaveCount(0);
    await page.reload();
    await expect(page.locator(".lt-active, .lt-strip .chip-menu").filter({ hasText: `not ${name}`, visible: true })).toBeVisible();
    await expect.poll(() => tagNames(page)).not.toContain(name);
    await filters(page);
    await chip(page).click();
    await pop.getByRole("button", { name: "Clear" }).click();
    await expect.poll(() => tagNames(page)).toContain(name);
  });
}

test("BSE shows no theme tags and a kept theme filter hides nothing there", async ({ page }) => {
  await page.goto("/?tab=dot");
  await filters(page);
  await chip(page).click();
  await page.getByRole("dialog", { name: "Filter by theme" }).locator(".chip-option").first().click();
  await page.keyboard.press("Escape");
  await page.goto("/?tab=dot&ex=BSE");
  await expect(symbols(page).first()).toBeVisible();
  await filters(page);
  await expect(chip(page)).toHaveCount(0);
  await expect(tags(page)).toHaveCount(0);
});

test("the theme list comes back after opening a chart from it on a phone", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) > 760, "computers open charts in a new tab");
  await page.goto("/?tab=dot");
  await tags(page).first().click();
  await panel(page).locator(".tp-stocks a").nth(1).click();
  await expect(page).toHaveURL(/\/chart\/NSE\//);
  await page.goBack();
  await expect(panel(page).locator(".tp-stocks li").first()).toBeVisible();
});

test("the chart shows all of a stock's themes; one opens its stocks and switches the chart in place", async ({ page }) => {
  await page.goto("/chart/NSE/TATAPOWER");
  const on = page.locator(".ct-themes button");
  await expect(on).toHaveCount(2);
  await on.filter({ hasText: "Renewable Energy" }).click();
  await expect(panel(page).getByRole("heading", { name: "Renewable Energy" })).toBeVisible();
  // Its other theme is one tap away.
  await panel(page).getByRole("group", { name: "TATAPOWER's themes" }).getByRole("button", { name: "Power & Utilities" }).click();
  await expect(panel(page).getByRole("heading", { name: "Power & Utilities" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(page).toHaveURL(/TATAPOWER/);
  await on.filter({ hasText: "Power & Utilities" }).click();
  await panel(page).getByRole("link", { name: /NTPC/ }).first().click();
  await expect(page).toHaveURL(/\/chart\/NSE\/NTPC/);
  await expect(panel(page)).toHaveCount(0);
  await expect(on).toHaveCount(1);
  // The next / previous keys now follow the theme.
  expect(await page.evaluate(() => localStorage.getItem("lb_chart_list"))).toContain("Power & Utilities");
});

test("theme names step aside while drawing", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 760, "computer layout");
  await page.goto("/chart/NSE/TATAPOWER");
  await expect(page.locator(".ct-themes")).toBeVisible();
  await page.locator(".ct-tool[aria-label^='Trend']").first().click();
  await expect(page.locator(".ct-themes")).toHaveCount(0);
});
