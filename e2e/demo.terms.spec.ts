// New Terms of use: a pop-up over the page the member is on (26 Nov 2026). The middleware marks such a
// request with x-lb-terms; here the test sends that mark itself (the demo has no sign-in). These guard
// the three failures members hit that day: a redirect loop that reloaded the page every second, Terms
// that jumped back to the top, and a pop-up that couldn't be scrolled to its end on phones.
import { devices, expect, test, type Page } from "@playwright/test";

test.use({ extraHTTPHeaders: { "x-lb-terms": "1" } });

const body = (page: Page) => page.locator(".terms-gate-body");

async function staysPut(page: Page, path: string) {
  // Real page loads only (the chart and screener update the address bar in place, which is fine).
  let navigations = 0;
  page.on("load", () => navigations++);
  await page.goto(path);
  await expect(page.getByRole("dialog", { name: "We've updated our Terms of use" })).toBeVisible();
  const loaded = navigations;
  await body(page).evaluate((el) => (el.scrollTop = 600));
  // Five seconds with no reload, redirect or reset of the reading position.
  await page.waitForTimeout(5000);
  expect(navigations).toBe(loaded);
  expect(new URL(page.url()).pathname).toBe(path);
  expect(await body(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(500);
}

async function agreeUnlocks(page: Page) {
  const agree = page.getByRole("button", { name: /agree/i }).last();
  await expect(agree).toBeDisabled();
  await page.getByRole("checkbox").check();
  await expect(agree).toBeDisabled(); // not until the end is reached
  await expect(agree).toHaveText(/Scroll to the end/);
}

for (const path of ["/", "/chart/NSE/RELIANCE"]) {
  test(`new Terms on ${path}: the page stays put, the text keeps its place, scrolling to the end unlocks "I agree"`, async ({ page }) => {
    await staysPut(page, path);
    await agreeUnlocks(page);
    const box = (await body(page).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect
      .poll(async () => {
        await page.mouse.wheel(0, 1500);
        return page.getByRole("button", { name: /agree/i }).last().textContent();
      })
      .toBe("I agree");
    await expect(page.getByRole("button", { name: "I agree" })).toBeEnabled();
  });
}

test.describe("on a phone", () => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

  test("new Terms: full screen, scrolls to the end by touch, and I agree is on screen", async ({ page, context }) => {
    await staysPut(page, "/");
    await agreeUnlocks(page);
    const cdp = await context.newCDPSession(page);
    const box = (await body(page).boundingBox())!;
    const x = Math.round(box.x + box.width / 2);
    const swipe = async () => {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: Math.round(box.y + box.height * 0.85) }] });
      for (let k = 1; k <= 6; k++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: Math.round(box.y + box.height * (0.85 - (0.7 * k) / 6)) }] });
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await expect
      .poll(async () => {
        await swipe();
        return page.getByRole("button", { name: /agree/i }).last().textContent();
      }, { timeout: 30_000 })
      .toBe("I agree");
    const agree = page.getByRole("button", { name: "I agree" });
    await expect(agree).toBeEnabled();
    await expect(agree).toBeInViewport({ ratio: 1 });
  });
});

test.describe("without the mark", () => {
  test.use({ extraHTTPHeaders: {} });

  test("no Terms pop-up", async ({ page }) => {
    await page.goto("/?tab=breakout");
    await expect(page.locator("tbody .symbol").first()).toBeVisible();
    await expect(page.locator(".terms-gate")).toHaveCount(0);
  });
});
