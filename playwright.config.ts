import { defineConfig, devices } from "@playwright/test";

// Two local servers, never production:
// - demo: a production build with no Supabase keys, so it shows sample data and skips login.
//   Used for the screener, admin, share and security-header tests.
// - auth: a dev server pointed at a fake Supabase address; tests stub its responses with
//   page.route. Used for login, error messages, "remember me" and page protection.
const DEMO_PORT = 3200;
const AUTH_PORT = 3201;
const chromium = process.env.PLAYWRIGHT_CHROMIUM ?? "/opt/pw-browsers/chromium";

export const FAKE_SUPABASE = "https://e2e-fake.supabase.co";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    trace: "retain-on-failure",
    launchOptions: { executablePath: chromium },
  },
  projects: [
    {
      name: "demo",
      testMatch: /demo\..*\.spec\.ts/,
      testIgnore: /demo\.mobile\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, baseURL: `http://localhost:${DEMO_PORT}` },
    },
    {
      name: "demo-mobile",
      // These run at both sizes: the motion and theme-tag tests cover phones and computers, and so do the lists and Today.
      testMatch: /demo\.(mobile|motion|theme-tags|lists|today)\.spec\.ts/,
      use: { ...devices["Pixel 7"], baseURL: `http://localhost:${DEMO_PORT}` },
    },
    {
      name: "auth",
      testMatch: /auth.*\.spec\.ts/,
      // Dev mode needs eval, which the site's security policy blocks; production is tested by "demo".
      use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${AUTH_PORT}`, bypassCSP: true },
    },
  ],
  webServer: [
    {
      command: `NEXT_DIST_DIR=.next-e2e npx next build && NEXT_DIST_DIR=.next-e2e npx next start -p ${DEMO_PORT}`,
      url: `http://localhost:${DEMO_PORT}/login`,
      timeout: 300_000,
      reuseExistingServer: !process.env.CI,
      env: { NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: "", VERCEL_ENV: "" },
    },
    {
      command: `npx next dev -p ${AUTH_PORT}`,
      url: `http://localhost:${AUTH_PORT}/login`,
      timeout: 300_000,
      reuseExistingServer: !process.env.CI,
      env: { NEXT_PUBLIC_SUPABASE_URL: FAKE_SUPABASE, NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e-anon-key" },
    },
  ],
});
