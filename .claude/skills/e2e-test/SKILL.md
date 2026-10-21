---
name: e2e-test
description: Run LuxBoom's Playwright end-to-end suite (screener, filters, share image, admin, login, page protection, security headers, phone layout) and fix what fails. Use after any UI, auth, middleware or header change, or when asked to test the app end to end.
---

# LuxBoom end-to-end tests

The suite lives in `e2e/` and is configured in `playwright.config.ts`. It starts two local servers itself; it never touches the live site or the real database.

| Project | Server | Covers |
|---|---|---|
| `demo` | production build with no Supabase keys (sample data), port 3200 | screener tabs and columns, search (no layout shift), channel menu, chips, NSE/BSE switch, share image, TradingView links, admin tabs, security headers and nonce CSP, clean console, no source maps |
| `demo-mobile` | same server, Pixel 7 | page never scrolls sideways, table scrolls with the stock pinned, top bar fits |
| `auth` | `next dev` pointed at a fake Supabase URL, port 3201; Supabase calls are stubbed with `page.route` | redirects to /login when signed out, forged access cookie rejected, sign-in errors, username → member address, remember me on/off cookies, admin email link never creates accounts |

## Run

```bash
npm run test:e2e                         # everything (~2 min; builds into .next-e2e)
npx playwright test --project=auth       # one project
npx playwright test e2e/demo.screener.spec.ts
npx playwright test --repeat-each=3      # flakiness check before handing over
```

Chromium comes from `/opt/pw-browsers/chromium` (override with `PLAYWRIGHT_CHROMIUM`); don't run `playwright install` in this environment. Delete `.next-e2e` to force a fresh production build. After a failure, `npx playwright show-trace test-results/<test>/trace.zip`.

## When something fails

Decide honestly whether the test or the app is wrong. Fix a wrong selector or wait in the test; fix a real bug in the app instead of weakening the assertion.

- Selectors: `getByRole` with a name, then `getByLabel`, then visible text. Scope alerts to the form (`page.locator("form").getByRole("alert")`), because Next.js adds its own route announcer with role alert.
- No fixed sleeps; use web-first assertions and `expect.poll`.
- Admin actions are disabled in demo mode by design; test their UI state, not their effect.
- Signed-in flows can't be completed against the fake Supabase on the server side (the middleware can't verify a fake token), so auth tests assert what the browser sends and stores.

## Adding a test

Put it in the file for its area (`demo.*.spec.ts` for anything visible with sample data, `auth.spec.ts` for login and protection). Keep each test independent, then run it three times.
