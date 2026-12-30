import { expect, test } from "@playwright/test";

// The Model Book: saved in this browser on the demo build.

test("model book: save a chart from its page, find it in the book, study it as it stood, edit and remove it", async ({ page }) => {
  await page.goto("/chart/NSE/ABB");
  const phone = page.viewportSize()!.width < 760;
  if (phone) {
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("dialog", { name: "More" }).getByRole("button", { name: "Model Book" }).click();
  } else {
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("menuitem", { name: "Save to Model Book" }).click();
  }
  const form = page.getByRole("dialog", { name: "Save ABB to Model Book" });
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form.getByRole("alert")).toContainText("Pick a folder");
  await form.getByLabel("Day to study").fill("2026-06-20"); // a Saturday: Friday's candle
  await form.getByRole("group", { name: "Folders" }).getByRole("button", { name: "VCP" }).click();
  await expect(form.getByLabel("Folder", { exact: true })).toHaveValue("VCP");
  await form.getByLabel("Note").fill("Tight, then a push on volume");
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form).toBeHidden();

  await page.goto("/model-book");
  const card = page.getByRole("listitem").filter({ hasText: "ABB" });
  await expect(card).toContainText("19 Jun 2026");
  await expect(card).toContainText(/Next 60 sessions: best \+[\d.]+%, worst −?[\d.]+%/);
  await page.getByRole("group", { name: "Folders" }).getByRole("button", { name: /^Mistakes/ }).click();
  await expect(card).toHaveCount(0);
  await page.getByRole("group", { name: "Folders" }).getByRole("button", { name: /^VCP/ }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // Study: the chart ends on the saved day, with the note beside it and no hint of what came next.
  await card.getByRole("link", { name: "Study" }).click();
  const bar = page.getByRole("toolbar", { name: "Replay controls" });
  await expect(bar.locator(".rp-date")).toContainText(/19 Jun/);
  const note = page.getByRole("complementary", { name: "Model Book note" });
  await expect(note).toContainText("Tight, then a push on volume");
  await expect(note).not.toContainText("best");
  await bar.getByRole("button", { name: "Forward one bar" }).click();
  await expect(bar.locator(".rp-date")).toContainText(/22 Jun/);
  await bar.getByRole("button", { name: "Exit replay" }).click();
  await expect(note).toContainText(/best \+/);

  // Back goes to the book, not the screener.
  if (phone) await page.goBack();
  else await page.locator('a[href="/model-book"]').first().click();
  await expect(page).toHaveURL(/\/model-book$/);
  await card.getByRole("button", { name: "Edit ABB" }).click();
  const edit = page.getByRole("dialog", { name: "ABB, 19 Jun 2026" });
  await edit.getByLabel("Folder", { exact: true }).fill("Leaders 2026");
  await edit.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("group", { name: "Folders" }).getByRole("button", { name: "Leaders 2026 1" })).toBeVisible();
  await page.getByRole("group", { name: "Folders" }).getByRole("button", { name: "Leaders 2026 1" }).click();
  await card.getByRole("button", { name: "Remove ABB" }).click();
  await card.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(card).toHaveCount(0);
});

test("model book: big movers shows winners beside ones that didn't work, and studying one hides the ending", async ({ page }) => {
  await page.goto("/model-book");
  await page.getByRole("group", { name: "Model Book" }).getByRole("button", { name: "Big movers" }).click();
  const cards = page.getByRole("list", { name: "Big movers" }).getByRole("listitem");
  await expect(cards).toHaveCount(4);
  // LuxBoom's own small chart takes over from the plain picture.
  await expect(page.getByRole("img", { name: "HAL chart with LuxBoom" })).toBeVisible();
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: /^Didn't work/ }).click();
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText("Didn't work");
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: /^All/ }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await cards.filter({ hasText: "HAL" }).getByRole("link", { name: "Study" }).click();
  await expect(page.getByRole("toolbar", { name: "Replay controls" }).locator(".rp-date")).toContainText(/11 May/);
  const note = page.getByRole("complementary", { name: "Model Book note" });
  await expect(note).toContainText("Big movers");
  await expect(note).not.toContainText(/best|Rose|Top after/);
});
