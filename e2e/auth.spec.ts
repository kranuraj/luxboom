import { expect, test, type Page, type Route } from "@playwright/test";
import { FAKE_SUPABASE } from "../playwright.config";

// Dev server pointed at a fake Supabase address. Supabase is a service we don't control from
// the browser test, so every call to it is stubbed here with page.route; no real accounts are used.

const now = () => Math.floor(Date.now() / 1000);
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const session = () => {
  const user = { id: "00000000-0000-4000-8000-000000000001", email: "tester@members.luxboom.app", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} };
  const token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: user.id, email: user.email, exp: now() + 3600, iat: now(), role: "authenticated", aud: "authenticated" })}.sig`;
  return { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: now() + 3600, refresh_token: "e2e-refresh", user };
};

type Reply = { status: number; body: object };

/** Stubs Supabase auth; returns the request bodies it saw. */
async function stubSupabase(page: Page, token: Reply, otp: Reply = { status: 200, body: {} }) {
  const seen: { path: string; body: Record<string, unknown> }[] = [];
  await page.route(`${FAKE_SUPABASE}/**`, async (route: Route) => {
    const url = new URL(route.request().url());
    seen.push({ path: url.pathname, body: route.request().postDataJSON() ?? {} });
    const reply = url.pathname.endsWith("/token") ? token : url.pathname.endsWith("/otp") ? otp : { status: 200, body: [] };
    await route.fulfill({ status: reply.status, contentType: "application/json", body: JSON.stringify(reply.body) });
  });
  return seen;
}

const authError = (code: string, message: string): Reply => ({ status: 400, body: { code, error_code: code, msg: message, message } });

test.describe("page protection", () => {
  for (const path of ["/", "/admin", "/profile", "/welcome", "/pending"]) {
    test(`${path} sends signed-out visitors to the login page`, async ({ request }) => {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status()).toBe(307);
      expect(new URL(res.headers().location, "http://x").pathname).toBe("/login");
    });
  }

  test("the Terms of use are open to everyone", async ({ request }) => {
    const res = await request.get("/terms", { maxRedirects: 0 });
    expect(res.status()).toBe(200);
  });

  test("the Android app's link file is open to everyone and names only the LuxBoom app", async ({ request }) => {
    const res = await request.get("/.well-known/assetlinks.json", { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    const links = await res.json();
    expect(links).toHaveLength(1);
    expect(links[0].target.package_name).toBe("app.luxboom.android");
  });

  test("a forged access cookie doesn't get a signed-out visitor in", async ({ request }) => {
    const forged = encodeURIComponent(JSON.stringify({ u: "anyone", approved: true, admin: true, needsProfile: false, t: Date.now() }));
    const res = await request.get("/admin", { maxRedirects: 0, headers: { cookie: `lb_access=${forged}` } });
    expect(res.status()).toBe(307);
    expect(new URL(res.headers().location, "http://x").pathname).toBe("/login");
  });
});

test.describe("sign in", () => {
  test.beforeEach(async ({ page, context }) => {
    // Someone who has been past the opening on this device before.
    await context.addCookies([{ name: "lb_opening", value: "1", domain: "localhost", path: "/" }]);
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in to LuxBoom" })).toBeVisible();
  });

  test("shows username or email, password and a ticked remember me", async ({ page }) => {
    await expect(page.getByLabel("Username or email")).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "password");
    await expect(page.getByLabel("Remember me on this device")).toBeChecked();
    await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeDisabled();
    await expect(page.getByRole("link", { name: /View on TradingView/ })).toHaveAttribute("href", "https://www.tradingview.com/u/luxbro/#published-scripts");
  });

  test("the pointers sit left of the form on computers; phones show the form alone, without scrolling", async ({ page }) => {
    const about = page.getByRole("complementary", { name: "About LuxBoom" });
    const form = page.locator("form");
    await expect(about.getByRole("listitem")).toHaveCount(4);
    const [a, f] = [(await about.boundingBox())!, (await form.boundingBox())!];
    expect(a.x + a.width).toBeLessThanOrEqual(f.x);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(about).toBeHidden();
    await expect(page.getByRole("link", { name: /View on TradingView/ })).toBeHidden();
    for (const [width, height] of [[390, 740], [320, 568]]) {
      await page.setViewportSize({ width, height });
      const button = (await page.getByRole("button", { name: "Sign in", exact: true }).boundingBox())!;
      expect(button.y + button.height, `${width} wide`).toBeLessThanOrEqual(height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("the eye button shows and hides the password; hidden by default", async ({ page }) => {
    const box = page.getByLabel("Password", { exact: true });
    await box.fill("maple482");
    await expect(box).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(box).toHaveAttribute("type", "text");
    await expect(box).toHaveValue("maple482");
    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(box).toHaveAttribute("type", "password");
  });

  test("signing in means agreeing to the Terms of use", async ({ page }) => {
    await expect(page.locator("form").getByRole("link", { name: "Terms of use" })).toHaveAttribute("href", "/terms");
  });

  test("a username signs in as its member address, lowercased", async ({ page }) => {
    const seen = await stubSupabase(page, authError("invalid_credentials", "Invalid login credentials"));
    await page.getByLabel("Username or email").fill("  Ravi.K ");
    await page.getByLabel("Password", { exact: true }).fill("not-the-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.locator("form").getByRole("alert")).toHaveText(/^Wrong username or password\. Forgot it\?/);
    expect(seen.find((s) => s.path.endsWith("/token"))?.body.email).toBe("ravi.k@members.luxboom.app");
  });

  test("an email instead of a username points members to their username, and the admin to the email link", async ({ page }) => {
    await stubSupabase(page, authError("invalid_credentials", "Invalid login credentials"));
    await page.getByLabel("Username or email").fill("admin@example.com");
    await page.getByLabel("Password", { exact: true }).fill("not-the-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const alert = page.locator("form").getByRole("alert");
    await expect(alert).toContainText("sign in with your LuxBoom username");
    await expect(alert).toContainText("Use the email link below");
  });

  test("other sign-in failures get a plain message, not the raw error", async ({ page }) => {
    await stubSupabase(page, authError("email_provider_disabled", "Email logins are disabled"));
    await page.getByLabel("Username or email").fill("someone");
    await page.getByLabel("Password", { exact: true }).fill("whatever-123");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.locator("form").getByRole("alert")).toHaveText("Sign-in with a password is switched off right now. Please contact the admin.");
  });

  test("remember me keeps the sign-in for months", async ({ page, context }) => {
    await stubSupabase(page, { status: 200, body: session() });
    await page.getByLabel("Username or email").fill("tester");
    await page.getByLabel("Password", { exact: true }).fill("right-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect.poll(async () => (await context.cookies()).find((c) => c.name.endsWith("-auth-token"))?.expires ?? 0).toBeGreaterThan(now() + 300 * 86400);
  });

  test("without remember me the sign-in ends with the browser", async ({ page, context }) => {
    await stubSupabase(page, { status: 200, body: session() });
    await page.getByLabel("Remember me on this device").uncheck();
    await page.getByLabel("Username or email").fill("tester");
    await page.getByLabel("Password", { exact: true }).fill("right-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect.poll(async () => (await context.cookies()).find((c) => c.name.endsWith("-auth-token"))?.expires).toBe(-1);
    expect((await context.cookies()).find((c) => c.name === "lb_remember")?.value).toBe("0");
  });

  test("the admin email link never creates accounts and doesn't reveal who has one", async ({ page }) => {
    const seen = await stubSupabase(page, { status: 200, body: {} });
    await page.getByRole("button", { name: "Admin? Sign in with an email link" }).click();
    await page.getByLabel("Admin email").fill("someone@example.com");
    await page.getByRole("button", { name: "Email me a sign-in link" }).click();
    await expect(page.locator("form").getByRole("status")).toHaveText("If someone@example.com has an account, a sign-in link is on its way.");
    const otp = seen.find((s) => s.path.endsWith("/otp"));
    expect(otp?.body.create_user).toBe(false);
  });
});
