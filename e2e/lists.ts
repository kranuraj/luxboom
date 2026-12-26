import { expect, type Page } from "@playwright/test";

/** A stock list's filters: on a computer the row itself, or the More panel when they don't all fit; on a phone the Filters panel, opened if it isn't. */
export async function filters(page: Page) {
  const panel = page.getByRole("dialog", { name: "Filters", exact: true });
  const button = page.getByRole("button", { name: /^(Filters|More)( \d+ on)?$/ });
  if ((page.viewportSize()?.width ?? 0) >= 760) {
    const strip = page.locator(".lt-strip");
    await expect(strip.locator(".chip").first()).toBeVisible();
    if (!(await panel.isVisible()) && !(await button.isVisible())) return strip;
  }
  if (!(await panel.isVisible())) await button.click();
  await expect(panel).toBeVisible();
  return panel;
}

export async function done(page: Page) {
  const button = page.getByRole("button", { name: "Done", exact: true });
  if ((page.viewportSize()?.width ?? 0) < 760 || (await button.isVisible())) await button.click();
  await expect(page.locator(".lt-panel")).toHaveCount(0);
}

/** A filter by its name: in the phone's panel, what it means is read after it. */
export const named = (name: string) => new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( |$)`);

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
