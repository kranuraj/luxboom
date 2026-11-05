import { expect, test } from "@playwright/test";

// Demo build: the admin screens render with sample people; actions are switched off.

test.beforeEach(async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Admin", level: 1 })).toBeVisible();
});

test("People, History and Exchanges tabs each show their panel", async ({ page }) => {
  const tabs = page.getByRole("tablist", { name: "Admin" });
  await expect(tabs.getByRole("tab")).toHaveText(["People", "History", "Exchanges", "Terms", "Themes", "RS", "Strategy", "Performance", "Security"]);

  await expect(page.getByRole("group", { name: "People" })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Search people" })).toBeVisible();

  await tabs.getByRole("tab", { name: "History" }).click();
  await expect(page.getByLabel("Days of history")).toHaveValue("90");

  await tabs.getByRole("tab", { name: "Exchanges" }).click();
  const exchanges = page.getByRole("group", { name: "Exchanges shown to members" });
  await expect(exchanges.getByRole("checkbox", { name: "NSE" })).toBeChecked();
  await expect(exchanges.getByRole("checkbox", { name: "BSE" })).toBeChecked();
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
  await page.getByRole("tablist", { name: "Admin" }).getByRole("tab", { name: "Themes" }).click();
  await expect(page.getByRole("heading", { name: "Themes", level: 2 })).toBeVisible();
  const list = page.getByRole("list", { name: "Themes" });
  await expect(list.getByText("Defence", { exact: true })).toBeVisible();
  await expect(list.getByText("Railways", { exact: true })).toBeVisible();
  await expect(page.getByText(/Not found: OLDNAME/)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Show the Themes tab to members/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Add theme" })).toBeDisabled();

  await page.getByRole("searchbox", { name: "Search themes" }).fill("irctc");
  await expect(list.getByText("Railways", { exact: true })).toBeVisible();
  await expect(list.getByText("Defence", { exact: true })).toHaveCount(0);
});

test("Security tab shows the 24-hour summary and the warnings log", async ({ page }) => {
  await page.getByRole("tablist", { name: "Admin" }).getByRole("tab", { name: "Security" }).click();
  await expect(page.getByRole("heading", { name: "Security", level: 2 })).toBeVisible();
  await expect(page.getByText("Wrong passwords")).toBeVisible();
  await expect(page.getByText("Rate limit hit").first()).toBeVisible();
  await page.getByRole("button", { name: "Warnings only" }).click();
  await expect(page.getByText("Password changed").first()).toBeVisible();
});

test("Admin → Performance shows strategy results by period and market", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("tab", { name: "Performance" }).click();
  const table = page.locator(".perf-table");
  await expect(table).toBeVisible();
  await expect(table.getByRole("rowheader", { name: /All signals/ })).toBeVisible();
  await page.getByRole("group", { name: "Strategy" }).getByRole("button", { name: "GD Breakout" }).click();
  await expect(table.getByRole("rowheader", { name: /within 5 days/ })).toBeVisible();
  await page.getByRole("group", { name: "Market" }).getByRole("button", { name: "Uptrend" }).click();
  await expect(page.locator(".perf-read").first()).toContainText("uptrend");
  await expect(page.locator(".perf-matrix")).toBeVisible();
});

test("Performance: verdicts, RS strategies and the monthly track record", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("tab", { name: "Performance" }).click();
  await expect(page.locator(".perf-verdict").first()).toBeVisible();
  await page.getByRole("group", { name: "Strategy" }).getByRole("button", { name: "BG started" }).click();
  await expect(page.locator(".perf-table").getByRole("rowheader", { name: /All signals/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Monthly track record" })).toBeVisible();
  await expect(page.locator(".perf-months tbody tr").first()).toBeVisible();
  await expect(page.getByText(/Working now\?/)).toBeVisible();
});

test("Strategy shows the best-so-far rules, today's matches and the track record", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("tab", { name: "Strategy" }).click();
  await expect(page.getByRole("heading", { name: "Strategy: best so far" })).toBeVisible();
  await expect(page.locator(".strategy-rules li")).toHaveCount(5);
  const rows = page.locator(".setup-live tbody tr");
  await expect(rows).toHaveCount(2);
  await page.getByRole("button", { name: "Show near misses" }).click();
  await expect(rows).toHaveCount(3);
  await expect(page.getByRole("heading", { name: "Track record" })).toBeVisible();
});
