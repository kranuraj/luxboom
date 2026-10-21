import { expect, test } from "@playwright/test";

// Public pages and the branded fallbacks.

test("privacy notice explains what is collected and links back", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: /Privacy/, level: 1 })).toBeVisible();
  await expect(page.getByText(/Supabase/).first()).toBeVisible();
  await expect(page.getByText(/IP address/i).first()).toBeVisible();
});

test("help page explains the signals and columns", async ({ page }) => {
  await page.goto("/help");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/GD Breakout/).first()).toBeVisible();
  await expect(page.getByText(/RSI/).first()).toBeVisible();
});

test("an unknown address shows the branded not-found page", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to the screener" })).toHaveAttribute("href", "/");
});

test("robots.txt keeps the site out of search engines", async ({ request }) => {
  const body = await (await request.get("/robots.txt")).text();
  expect(body).toMatch(/Disallow: \//);
});
