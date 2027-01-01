import { expect, test } from "@playwright/test";

test("Today: new listings doing well, and View all shows every new listing with its date, as a list or charts", async ({ page }) => {
  await page.goto("/");
  const card = page.locator(".td-gain", { hasText: "New listings doing well" });
  await expect(card.getByRole("link")).toHaveCount(3);
  await card.getByRole("button", { name: "View all" }).click();
  const list = page.getByRole("region", { name: "Recently listed" });
  await expect(list.locator("tbody tr")).toHaveCount(3);
  await list.getByRole("button", { name: "All", exact: true }).click();
  await expect(list.locator("tbody tr")).toHaveCount(5);
  await expect(list.getByRole("columnheader", { name: "Listed", exact: true })).toBeVisible();
  await list.getByRole("button", { name: /grid|chart/i }).first().click();
  await expect(list.locator(".mini-grid > li")).toHaveCount(5);
  await list.getByRole("button", { name: "Today" }).click();
  await expect(card).toBeVisible();
});
