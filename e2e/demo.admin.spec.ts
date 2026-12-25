import { expect, test } from "@playwright/test";

// Demo build: the admin screens render with sample people; actions are switched off.

test.beforeEach(async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Admin", level: 1 })).toBeVisible();
});

test("People and the merged Settings tab (history, exchanges, charts, RS, themes) show their panels", async ({ page }) => {
  const tabs = page.getByRole("tablist", { name: "Admin" });
  await expect(tabs.getByRole("tab")).toHaveText(["People", "Settings", "Lab", "Terms", "Security"]);

  await expect(page.getByRole("group", { name: "People" })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Search people" })).toBeVisible();

  await tabs.getByRole("tab", { name: "Settings" }).click();
  const menu = page.getByRole("navigation", { name: "Settings" });
  await expect(menu.getByRole("button")).toHaveCount(5);
  await menu.getByRole("button", { name: /^History/ }).click();
  await expect(page.getByLabel("Days of history")).toHaveValue("90");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await menu.getByRole("button", { name: /^Exchanges/ }).click();

  const exchanges = page.getByRole("group", { name: "Exchanges shown to members" });
  await expect(exchanges.getByRole("checkbox", { name: "NSE" })).toBeChecked();
  await expect(exchanges.getByRole("checkbox", { name: "BSE" })).toBeChecked();

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await menu.getByRole("button", { name: /^Charts/ }).click();
  const charts = page.getByRole("group", { name: "Charts members can open" });
  await expect(charts.getByRole("checkbox", { name: "LuxChart" })).toBeChecked();
  await expect(charts.getByRole("checkbox", { name: "TradingView" })).toBeChecked();
});

test("people list groups members and searches by username", async ({ page }) => {
  const people = page.getByRole("group", { name: "People" });
  await people.getByRole("button", { name: /Members/ }).click();
  await expect(page.getByText("vikramswing", { exact: true })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search people" }).fill("no-one-here");
  await expect(page.getByText("No one matches that search.")).toBeVisible();
});

test("admin actions are switched off in demo mode", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Add member" })).toBeDisabled();
  await expect(page.getByText("Demo mode: sample people, actions are off.")).toBeVisible();
});

test("Terms tab shows the current version, who still has to agree, and the agreement log", async ({ page }) => {
  await page.getByRole("tablist", { name: "Admin" }).getByRole("tab", { name: "Terms" }).click();
  await expect(page.getByRole("heading", { name: /Terms of use · version \d+/ })).toBeVisible();
  await expect(page.getByText(/agreed to this version/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Agreement log" })).toBeVisible();
  await expect(page.getByText("No one has answered the terms yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit terms" })).toBeDisabled();
  await expect(page.getByRole("link", { name: "View the public terms page" })).toHaveAttribute("href", "/terms");
});

test("Themes tab lists the baskets, the members switch, and missing symbols", async ({ page }) => {
  await page.getByRole("tablist", { name: "Admin" }).getByRole("tab", { name: "Settings" }).click();
  await page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: /^Themes/ }).click();
  await expect(page.getByRole("heading", { name: "Themes", level: 2 })).toBeVisible();
  const list = page.getByRole("list", { name: "Themes" });
  await expect(list.getByText("Defence", { exact: true })).toBeVisible();
  await expect(list.getByText("Railways", { exact: true })).toBeVisible();
  await expect(page.getByText(/Not found: OLDNAME/)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Show the Themes page to members/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Add theme" })).toBeDisabled();

  await page.getByRole("searchbox", { name: "Search themes" }).fill("irctc");
  await expect(list.getByText("Railways", { exact: true })).toBeVisible();
  await expect(list.getByText("Defence", { exact: true })).toHaveCount(0);
});

test("Security tab shows the 24-hour summary and the warnings log", async ({ page }) => {
  await page.getByRole("tablist", { name: "Admin" }).getByRole("tab", { name: "Security" }).click();
  await expect(page.getByRole("heading", { name: "Security", level: 2 })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "warnings in the last 24 hours" })).toBeVisible();
  await expect(page.getByText("Failed passwords")).toBeVisible();
  await expect(page.locator(".sx-row").filter({ hasText: "Rate limit hit" }).first()).toBeVisible();
  await expect(page.locator(".sx-row").filter({ hasText: "Password changed" })).toHaveCount(0);
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: "Everything" }).click();
  await expect(page.locator(".sx-row").filter({ hasText: "Password changed" }).first()).toBeVisible();
  // Tapping a member filters the log to them.
  await page.getByRole("button", { name: "@meera.trades" }).first().click();
  await expect(page.getByRole("searchbox", { name: "Search the security log" })).toHaveValue("meera.trades");
});

test("Lab scores each lens against the average theme stock", async ({ page }) => {
  await page.getByRole("tablist", { name: "Admin" }).getByRole("tab", { name: "Lab" }).click();
  await expect(page.getByRole("heading", { name: "Lab", level: 2 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Theme lenses" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Stock lists" })).toBeVisible();
  await expect(page.getByText("Average theme stock").first()).toBeVisible();
  await page.getByRole("group", { name: "Sessions after the pick" }).getByRole("button", { name: "20d" }).click();
  await expect(page.getByRole("group", { name: "Sessions after the pick" }).getByRole("button", { name: "20d" })).toHaveAttribute("aria-pressed", "true");
});

test("Profile → Appearance switches the whole site to dark and remembers it", async ({ page }) => {
  await page.goto("/profile");
  const group = page.getByRole("radiogroup", { name: "Appearance" });
  await group.getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.goto("/?tab=breakout");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.goto("/profile");
  await page.getByRole("radiogroup", { name: "Appearance" }).getByRole("radio", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("the backtest shows what is left after costs and the market, and marks the older years' best entry", async ({ page }) => {
  await page.getByRole("tablist", { name: "Admin" }).getByRole("tab", { name: "Lab" }).click();
  const table = page.getByRole("table").filter({ has: page.getByRole("columnheader", { name: "Months ahead" }) });
  await expect(table.getByRole("row")).toHaveCount(5);
  await expect(table.getByRole("row", { name: /Between 10 and 20 EMA/ })).toContainText("Best on the older years");
  await expect(table.getByRole("row", { name: /Back to 10 EMA/ })).toContainText("22 of 32");
});

test("the Lab's crypto paper trades say they use pretend money, with both coins and their trades", async ({ page }) => {
  await page.getByRole("tablist", { name: "Admin" }).getByRole("tab", { name: "Lab" }).click();
  const box = page.getByRole("region", { name: "Crypto paper trading" });
  await expect(box).toContainText("no order is ever placed");
  await expect(box.getByRole("table").first().getByRole("row")).toHaveCount(3);
  await expect(box.getByRole("table").nth(1)).toContainText("Bitcoin");
});
