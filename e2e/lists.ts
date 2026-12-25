import { expect, type Page } from "@playwright/test";

/** The Filters panel of a stock list, opened if it isn't. */
export async function filters(page: Page) {
  const panel = page.getByRole("dialog", { name: "Filters", exact: true });
  if (!(await panel.isVisible())) await page.getByRole("button", { name: /^Filters( \d+ on)?$/ }).click();
  await expect(panel).toBeVisible();
  return panel;
}

export async function done(page: Page) {
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator(".lt-panel")).toHaveCount(0);
}

/** Every column of every list, computer and phone. */
export const COLUMNS = {
  breakout: ["gd", "breakout", "ltp", "ema", "vol", "delta", "adr", "rsi", "high"],
  dot: ["gd", "ltp", "ema", "vol", "adr", "rsi", "high"],
  rt: ["status", "breakout", "ltp", "trigger", "stop", "from", "tight", "setup", "ema", "adr", "rsi"],
  rs: ["ltp", "ts", "ms", "m12", "tt", "rsNh", "rsBefore", "bg", "day", "high", "ema", "vol", "adr", "rsi"],
};
export const allColumns = (page: Page) =>
  page.addInitScript((lists) => {
    for (const [id, keys] of Object.entries(lists)) for (const end of ["", "_phone"]) localStorage.setItem(`lb_cols_${id}${end}`, JSON.stringify(keys));
  }, COLUMNS);
