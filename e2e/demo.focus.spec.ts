import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Keyboard and screen readers on the chart: side sheets keep the focus, and its panels pass the WCAG scan.

async function open(page: Page) {
  await page.goto("/chart/NSE/RELIANCE");
  await expect(page.getByTestId("chart").locator("canvas").first()).toBeVisible();
  await expect(page.locator(".ct-loading")).toHaveCount(0);
}
const wcag = async (page: Page) => (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);

test("Create alert keeps Tab inside, closes with Escape from anywhere, and hands the focus back", async ({ page }) => {
  await open(page);
  const button = page.getByRole("button", { name: "Create alert" }).first();
  await button.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: /Create alert/ });
  await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  // A click on plain text leaves the focus on the page; Escape still closes it.
  await dialog.getByRole("heading").click();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(button).toBeFocused();
});

for (const theme of ["light", "dark"]) {
  test(`the chart, its indicators, settings and alert pass the WCAG scan (${theme})`, async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "lb_theme", value: theme, url: baseURL! }]);
    await open(page);
    await page.getByRole("navigation", { name: "Stock lists" }).getByRole("button", { name: /Breakout/ }).click();
    // The sample signals change with the date: open one that is on the list today.
    await page.locator(".sp-row").first().click();
    await expect(page.locator('.sp-row[aria-current="true"]')).toBeVisible();
    expect(await wcag(page)).toEqual([]);
    await page.getByRole("toolbar", { name: "Chart toolbar" }).getByRole("button", { name: "Indicators" }).click();
    await expect(page.getByRole("checkbox", { name: /LuxVol/ })).toBeVisible();
    expect(await wcag(page)).toEqual([]);
    await page.getByRole("button", { name: "Create alert" }).first().click();
    await expect(page.getByRole("dialog", { name: /Create alert/ })).toBeVisible();
    await page.waitForTimeout(300); // the sheet slides in
    expect(await wcag(page)).toEqual([]);
  });
}
