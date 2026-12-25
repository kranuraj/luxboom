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

test("the highlight slides between tabs and switches, only after a click, and ends in place", async ({ page }) => {
  await page.goto("/?tab=rt");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  expect((await moved(page)).filter(([n]) => n.endsWith("script"))).toEqual([]); // the tab in the address is simply there
  await forget(page);
  if (phone(page)) await page.locator(".setup-seg-item").first().click();
  else await page.locator("#tab-rs").click();
  await expect.poll(async () => (await moved(page)).filter(([n]) => n.endsWith("script"))).toEqual([[phone(page) ? "setup-seg-item::before script" : "tab-rs::after script", 200]]);
  if (phone(page)) return;
  await forget(page);
  await page.getByRole("group", { name: "Exchange" }).getByRole("button", { name: "BSE" }).click();
  await expect.poll(async () => (await moved(page)).filter(([n]) => n.includes("::before"))).toEqual([["BSE::before script", 200]]);
  await page.waitForTimeout(300);
  const box = await page.locator('.topbar .segmented [aria-pressed="true"]').evaluate((el) => [parseFloat(getComputedStyle(el, "::before").width), el.getBoundingClientRect().width]);
  expect(Math.abs(box[0] - box[1])).toBeLessThan(0.6);
});

test("the star pops when a stock is added, not when it is taken off", async ({ page }) => {
  test.skip(phone(page), "computer layout");
  await page.goto("/?tab=breakout");
  const star = page.locator("tbody .watch-star").first();
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  const pops = async () => (await moved(page)).filter(([n, d]) => n.includes("lucide-star") && d === 260).length;
  expect(await pops()).toBe(1);
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "false");
  expect(await pops()).toBe(1);
});

test("the list fades in, and the phone Menu slides up", async ({ page }) => {
  await page.goto("/?tab=breakout");
  await expect.poll(async () => (await moved(page)).some(([n]) => n === "list list-in")).toBe(true);
  if (!phone(page)) return;
  await page.locator(".pnav-item").last().click();
  await expect.poll(async () => (await moved(page)).find(([n]) => n === "pmenu pmenu-in")?.[1]).toBe(180);
});

test("nothing slides or pops for people who turn motion off", async ({ page }) => {
  test.skip(phone(page), "computer layout");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?tab=breakout");
  await page.locator("tbody .watch-star").first().click();
  await page.locator("#tab-rs").click();
  await expect(page.locator("#tab-rs")).toHaveAttribute("aria-selected", "true");
  expect((await moved(page)).filter(([n]) => n.endsWith("script"))).toEqual([]);
});

test("phone: each bottom bar icon moves once when its section is picked", async ({ page }) => {
  test.skip(!phone(page), "phone layout");
  await page.goto("/?tab=breakout");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  const runs = async () => (await moved(page)).filter(([n]) => n.endsWith("script")).map(([, d]) => d);
  const item = (name: string) => page.locator(".pnav-item").and(page.getByLabel(name, { exact: true }));
  expect(await runs()).toEqual([]); // not while the page loads
  for (const [name, times] of [["Themes", [320, 320, 320, 320]], ["Today", [450]], ["Menu", [260, 260, 260]], ["Stocks", [380]]] as const) {
    await forget(page);
    await item(name).tap();
    await expect(item(name)).toHaveAttribute("aria-current", "page");
    expect(await runs()).toEqual(times);
    await item(name).tap(); // already open
    expect(await runs()).toEqual(times);
  }
});

test.describe("the first opening, before signing in", () => {
  const welcome = "Welcome to LuxBoom";
  test.beforeEach(({ page }) => page.setViewportSize({ width: 390, height: 844 }));

  test("computers go straight to the sign-in page", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in to LuxBoom" })).toBeVisible();
    await expect(page.locator(".op")).toHaveCount(0);
    expect(await page.locator(".lx").evaluate((e) => e.hasAttribute("inert"))).toBe(false);
  });

  test("plays over the sign-in page once per device, then gives way to it by itself", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/login");
    const film = page.getByRole("dialog", { name: welcome });
    await expect(film).toBeVisible();
    await expect(page.locator(".op-lines [data-on]")).toHaveText(/Less searching/);
    await expect(page.locator(".op-lines [data-on]")).toHaveText(/Fresh breakouts/, { timeout: 10_000 });
    await expect(film).toHaveCount(0, { timeout: 25_000 });
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe("/login");
    await page.reload();
    await expect(page.getByRole("heading", { name: "Sign in to LuxBoom" })).toBeVisible();
    await expect(film).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("never covers a message, and its words fit every phone", async ({ page }) => {
    await page.goto("/login?ended=1");
    await expect(page.getByRole("heading", { name: "Sign in to LuxBoom" })).toBeVisible();
    await expect(page.getByRole("dialog", { name: welcome })).toHaveCount(0);
    for (const [width, height] of [[320, 568], [360, 740], [390, 844], [740, 360]]) {
      await page.setViewportSize({ width, height });
      await page.goto("/login");
      await expect(page.locator(".op-lines [data-on]")).toBeVisible();
      const out = await page.locator(".op-lines span, .op-skip").evaluateAll((els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth; }).length);
      expect(out, `${width} wide`).toBe(0);
    }
  });

  test("a tap anywhere, Skip or Escape goes straight to signing in", async ({ page, context }) => {
    for (const go of [() => page.locator(".op canvas").click(), () => page.getByRole("link", { name: "Skip" }).click(), () => page.keyboard.press("Escape")]) {
      await context.clearCookies();
      await page.goto("/login");
      await expect(page.locator(".op-lines [data-on]")).toBeVisible();
      await go();
      await expect(page.getByRole("dialog", { name: welcome })).toHaveCount(0, { timeout: 3000 });
      expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe("/login");
    }
  });

  test("with less motion asked for, it is a still picture that gives way too", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/login");
    const shot = () => page.locator(".op canvas").evaluate((c: HTMLCanvasElement) => c.toDataURL().length + c.toDataURL().slice(-400));
    await expect(page.locator(".op-lines [data-on]")).toHaveText(/Less searching/);
    const first = await shot();
    await page.waitForTimeout(600);
    expect(await shot()).toBe(first);
    await expect(page.getByRole("dialog", { name: welcome })).toHaveCount(0, { timeout: 8000 });
  });
});
