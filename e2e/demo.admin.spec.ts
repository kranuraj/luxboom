import { expect, test } from "@playwright/test";

// Demo build: the admin screens render with sample people; actions are switched off.

test.beforeEach(async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Admin", level: 1 })).toBeVisible();
});

test("People, History and Exchanges tabs each show their panel", async ({ page }) => {
  const tabs = page.getByRole("tablist", { name: "Admin" });
  await expect(tabs.getByRole("tab")).toHaveText(["People", "History", "Exchanges", "Terms"]);

  await expect(page.getByRole("tablist", { name: "People" })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Search people" })).toBeVisible();

  await tabs.getByRole("tab", { name: "History" }).click();
  await expect(page.getByLabel("Days of history")).toHaveValue("90");

  await tabs.getByRole("tab", { name: "Exchanges" }).click();
  const exchanges = page.getByRole("group", { name: "Exchanges shown to members" });
  await expect(exchanges.getByRole("checkbox", { name: "NSE" })).toBeChecked();
  await expect(exchanges.getByRole("checkbox", { name: "BSE" })).toBeChecked();
});

test("people list groups members and searches by username", async ({ page }) => {
  const people = page.getByRole("tablist", { name: "People" });
  await people.getByRole("tab", { name: /Members/ }).click();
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
  await expect(page.getByText(/members have agreed to this version/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Agreement log" })).toBeVisible();
  await expect(page.getByText("No one has answered the terms yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit terms" })).toBeDisabled();
  await expect(page.getByRole("link", { name: "View the public terms page" })).toHaveAttribute("href", "/terms");
});
