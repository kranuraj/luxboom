import { expect, test } from "@playwright/test";

// Production build: security headers and a clean console on every page.

const PAGES = ["/", "/admin", "/login"];

for (const path of PAGES) {
  test(`security headers on ${path}`, async ({ request }) => {
    const res = await request.get(path, { maxRedirects: 0 });
    const h = res.headers();
    expect(h["content-security-policy"]).toContain("default-src 'self'");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"]).toContain("object-src 'none'");
    // Scripts need this request's nonce; inline and eval are not allowed in production.
    const scriptSrc = h["content-security-policy"].split(";").find((d) => d.trim().startsWith("script-src")) ?? "";
    expect(scriptSrc).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["strict-transport-security"]).toContain("max-age=");
    expect(h["permissions-policy"]).toContain("geolocation=()");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test(`no console errors on ${path}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });
}

test("each request gets a fresh script nonce", async ({ request }) => {
  const nonce = async () => (await request.get("/")).headers()["content-security-policy"].match(/'nonce-([^']+)'/)?.[1];
  const [a, b] = [await nonce(), await nonce()];
  expect(a).toBeTruthy();
  expect(a).not.toBe(b);
});

test("no source maps are served", async ({ page, request }) => {
  const scripts: string[] = [];
  page.on("response", (r) => r.url().endsWith(".js") && scripts.push(r.url()));
  await page.goto("/?tab=breakout");
  await page.waitForLoadState("networkidle");
  expect(scripts.length).toBeGreaterThan(0);
  const res = await request.get(`${scripts[0]}.map`);
  expect(res.status()).toBe(404);
});

test("AI crawlers and scripted clients are refused; preview bots and browsers are not", async ({ request }) => {
  for (const agent of ["Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)", "ClaudeBot/1.0", "python-requests/2.32", "curl/8.5.0", "Scrapy/2.11"]) {
    const res = await request.get("/", { headers: { "user-agent": agent } });
    expect(res.status(), agent).toBe(403);
  }
  const preview = await request.get("/robots.txt", { headers: { "user-agent": "WhatsApp/2.23" } });
  expect(preview.status()).toBe(200);
  const browser = await request.get("/", { headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36" } });
  expect(browser.status()).toBe(200);
  expect(browser.headers()["x-robots-tag"]).toContain("noai");
});

test("members can't select, copy or print (right-click allowed); no on-screen watermark", async ({ page }) => {
  await page.goto("/?guard=1&tab=breakout");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  await expect(page.locator(".guard-watermark")).toHaveCount(0);
  expect(await page.evaluate(() => getComputedStyle(document.body).userSelect)).toBe("none");
  // Copy is cancelled; right-click is allowed.
  const cancelled = await page.evaluate(() => {
    const target = document.querySelector("tbody .symbol")!;
    const copy = new Event("copy", { bubbles: true, cancelable: true });
    const menu = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    target.dispatchEvent(copy);
    target.dispatchEvent(menu);
    return [copy.defaultPrevented, menu.defaultPrevented];
  });
  expect(cancelled).toEqual([true, false]);
  // The search box still takes text.
  await page.getByRole("searchbox", { name: "Search stocks" }).fill("SUN");
  await expect(page.getByRole("searchbox", { name: "Search stocks" })).toHaveValue("SUN");
  // Printing shows a blank page.
  await page.emulateMedia({ media: "print" });
  expect(await page.evaluate(() => getComputedStyle(document.querySelector("main") ?? document.body.firstElementChild!).display)).toBe("none");
});

test("own menus (data-menu-ok) hide the browser menu without a security log entry", async ({ page }) => {
  await page.goto("/?guard=1&tab=breakout");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  const reports: string[] = [];
  page.on("request", (r) => r.method() === "POST" && r.headers()["next-action"] && reports.push(r.url()));
  const prevented = await page.evaluate(() => {
    const b = document.createElement("button");
    b.setAttribute("data-menu-ok", "");
    document.body.appendChild(b);
    const menu = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    b.dispatchEvent(menu);
    return menu.defaultPrevented;
  });
  expect(prevented).toBe(true);
  await page.waitForTimeout(500);
  expect(reports).toEqual([]);
});

test("admins (the demo viewer) aren't restricted", async ({ page }) => {
  await page.goto("/?tab=breakout");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  await expect(page.locator(".guard-watermark")).toHaveCount(0);
  expect(await page.evaluate(() => getComputedStyle(document.body).userSelect)).not.toBe("none");
});

test("the Print Screen key is noticed without breaking the page", async ({ page }) => {
  await page.goto("/?guard=1&tab=breakout");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
  await page.keyboard.press("PrintScreen");
  await expect(page.locator("tbody .symbol").first()).toBeVisible();
});

test("chart pages may be framed only by this site (split view)", async ({ request }) => {
  const res = await request.get("/chart/NSE/ITC", { maxRedirects: 0 });
  const h = res.headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'self'");
  expect(h["x-frame-options"]).toBe("SAMEORIGIN");
});
