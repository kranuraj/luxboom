import { expect, type Page, test } from "@playwright/test";

/** Notes every animation that starts, as "class::pseudo name", with how long it takes. */
const watch = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { moved: [string, number][] };
    w.moved = [];
    const real = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const o = typeof options === "object" ? options : {};
      w.moved.push([`${this.id || this.getAttribute("class") || this.textContent}${o.pseudoElement ?? ""} script`, Number(o.duration)]);
      return real.call(this, frames, options);
    };
    addEventListener("animationstart", (e) => {
      const a = document.getAnimations().find((x) => (x as CSSAnimation).animationName === e.animationName);
      w.moved.push([`${(e.target as Element).getAttribute("class")} ${e.animationName}`, Number(a?.effect?.getTiming().duration ?? 0)]);
    }, true);
  });
const moved = (page: Page) => page.evaluate(() => (window as unknown as { moved: [string, number][] }).moved);
const forget = (page: Page) => page.evaluate(() => void ((window as unknown as { moved: unknown[] }).moved = []));
const phone = (page: Page) => (page.viewportSize()?.width ?? 0) < 760;

test.beforeEach(async ({ page }) => {
  await watch(page);
});

test("menus grow out of their button, quickly", async ({ page }) => {
  test.skip(phone(page), "computer layout");
  await page.goto("/?tab=breakout");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  for (const [button, panel] of [[".menu > summary", "menu-panel"], ["main .chip[aria-haspopup]", "chip-popover"]]) {
    await forget(page);
    await page.locator(button).first().click();
    await expect.poll(async () => (await moved(page)).find(([n]) => n.startsWith(panel) && n.endsWith("menu-in"))?.[1]).toBe(150);
    await page.keyboard.press("Escape");
    if (panel === "menu-panel" && (await page.locator(".menu[open]").count())) await page.locator(".menu > summary").click();
  }
});
