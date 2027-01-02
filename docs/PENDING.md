# Owner to-do list

The things only the owner can do (in Supabase, Vercel, GitHub). When the owner asks
"what are the pending tasks", read this whole list back, and tick items off here once
they confirm them.

## Needed now

- [ ] **Gap-up follow-through scan (on trial, only you see it; built 2 Jan, on `next`):** run `supabase/gap-follow.sql` in Supabase → SQL Editor (it ends with 1), then tell Claude ("gap sql done"). Then it can be merged, and a scan by hand fills the list.
- [ ] **Tidy the GitHub branches (once, after the next merge):** Actions → Tidy branches → Run workflow. Only main and next stay.
- [x] (SQL ran; live 1 Jan) **Monthly momentum scan (on trial, only you see it):** nothing more to do.

- [x] (SQL ran and live 31 Dec; the next scan fills the list) **Double bottom scan (on trial, only you see it):** nothing more to do.

- [x] (SQL ran and live 30 Dec; the next scan fills the shelf) **Model Book → Big movers:** nothing more to do.

- [x] (SQL ran 30 Dec; waiting to be merged) **CAN SLIM scan (built 30 Dec, on `next`):** run `supabase/canslim.sql` in Supabase → SQL Editor (it ends with 1), then tell Claude ("canslim sql done"). Then it can be merged; the list fills over the next few hourly scans.

- [x] (SQL ran 28 Dec.) **Cloud Squeeze and Super Cloud Squeeze scans:** run `supabase/cloud-squeeze.sql` in Supabase → SQL Editor. They
  appear in Admin → Screeners and fill at the next scan. The numbers (EMA 10 and 20) can be edited there.
- [x] **Surveillance badge (ESM / ASM / GSM / trade-to-trade):** `supabase/surveillance.sql` run (owner, 27 Dec). Badges
  appear after it is merged and one NSE scan has run.
- [x] Security check SQL before the free members (27 Dec, passed): every table has row security, strangers can read only the Terms,
  no public storage, expiry is enforced.
- [x] Supabase → Authentication → Sign In / Providers: turn off **Allow new users to sign up** (Admin still adds members).
- [ ] Admin: one member has no end date; set one if that isn't meant to be.
- [x] Optional tidy-up (SQL editor): `revoke all on public.push_subscriptions from anon;`
- [x] (SQL ran 27 Dec, first run stored.) **Results and IPOs on Today:** the job "Results and IPOs" now runs by itself at about 8 am and 8 pm.
- [x] (SQL ran and merged 26 Dec) **Tight leaders scan (built 26 Dec):** run `supabase/tight-leaders.sql` in Supabase → SQL Editor (it ends with 1), then tell Claude ("tight leaders sql done"). Then it can be merged, and a scan by hand fills the list.
- [x] (SQL ran and merged 26 Dec) **Four pattern scans (built 26 Dec):** run `supabase/pattern-scans.sql` in Supabase → SQL Editor (it ends with 4), then tell Claude ("pattern sql done"). Then it can be merged, and a scan by hand fills the lists.
- [x] (live 25 Dec) **Model Book (built 25 Dec, on `next`):** run `supabase/model-book.sql` in Supabase → SQL Editor (it ends with 4), then tell Claude ("model book sql done"). It waits on `next` until then.
- [x] (SQL ran and merged 25 Dec) **DVRS on the RS tab:** run `supabase/dvrs-screener.sql` in Supabase → SQL Editor (it ends with 18), then tell Claude ("dvrs sql done"). Then it can be merged, and a scan by hand fills in the numbers.
- [x] (ran 25 Dec) **RS days on the RS tab:** run `supabase/rs-days.sql` in Supabase → SQL Editor, then tell Claude ("rs days done"). The column stays hidden until it has numbers (the next scan after that); the rest of the RS tab works without it.
- [x] (ran 25 Dec) **DVRS ratings box, 1M to 12M:** `supabase/rs-ratings-periods.sql`. The numbers fill in with the next scan that writes data.
- [x] (ran 25 Dec) **More themes (56 new, 83 in all):** look through the list Claude sent, then run `supabase/more-themes.sql` in Supabase → SQL Editor (it ends with "83 themes, 678 stocks" if only the starter themes were there). Themes you already have are left as they are. They get their readings with the next full scan. Works with or without the theme tags merge.
- [x] (switched on 25 Dec) **Before announcing theme tags to members:** Admin → Themes → "Show the Themes page to members" must be on; the tags, the filter and the names on the chart follow the same switch.
- [x] **Scan "Highest volume + gap up":** SQL ran and first scan done 23 Dec (41 stocks).
- [x] (SQL ran and merged 23 Dec.) **NSE prices every 15 minutes (built 23 Dec, on `next`):** run `supabase/live-prices.sql` in Supabase → SQL Editor, then tell Claude ("live prices sql done"). The site shows the scan's prices as before until it is run and merged. NSE's terms allow personal, non-commercial use and ask for permission to redistribute; the owner chose to go ahead as a non-commercial site.
- [ ] After the glass bars go live, on your phone: scroll Today and a list (still smooth?), slide a finger along the bottom bar, and in Scans swipe "Tight leaders" sideways (stock names stay put, no up-and-down movement).
- [ ] **Try the Scan tab once (live since 23 Dec):** set a filter, open a chart, come back; the filter should still be on.
- [ ] **Crypto paper trading (live since 23 Dec):** open Admin → Lab once and check that the Bitcoin and Ethereum prices load.
- [x] **Lab backtest after costs, against the market:** live and run on real data on 23 Dec (it runs again with each Friday evening scan).
- [ ] **Lab report:** run `docs/sql/lab-report.sql` in Supabase → SQL Editor (read-only) and paste the one result cell to Claude, for insights from the forward test.
- [x] (SQL ran 22 Dec; the next scan saves the key.) **Alert notifications can't be turned on (found 22 Dec):** run `supabase/push-key.sql` in Supabase → SQL Editor, then tell Claude ("push key sql done"). The database refused the notification key the scan saves, since at least 10 Dec. No code waits on it; the next scan saves the key, then turn notifications on in the Alerts panel on each device.
- [ ] **Code security (free on public repos):** GitHub → Settings → Code security: turn on Secret scanning, Push protection and Dependabot security updates. See docs/AUDIT-2026-12.md.
- [x] (ran 17 Dec) **Hourly scans (9:33 am–2:33 pm IST):** run `supabase/scan-hourly.sql` in Supabase → SQL Editor, then tell Claude ("hourly sql done"). The site's "next update" clock waits on `next` until then. Watch the first week for Yahoo blocks or Supabase egress (5 GB/month).
- [x] (Done 17 Dec: passes with the key, 4 of 4 checks.) **Live smoke check (Vercel firewall lets it through):** make up a long random value (a password manager can generate one; 30+ characters). (1) GitHub → Settings → Secrets and variables → Actions → New secret `SMOKE_KEY` = that value. (2) Vercel → luxboom-txfl → Firewall → Add rule "Smoke check": If **Request Header** `x-luxboom-smoke` **Equals** that value → **Bypass**; Publish. Then tell Claude ("smoke key done"). Until then the check skips with a warning.
- [x] (ran 16 Dec) **Backtest (Admin → Lab): GD Breakout, LuxSuper breakout, GD + LuxSuper, green dot + LuxSuper:** run `supabase/backtest.sql` in Supabase → SQL Editor, then tell Claude ("backtest sql done"). Admins only. The code waits on `next` until then.
- [x] (ran 13 Dec) **Circuit chip on the chart:** run `supabase/price-bands.sql` in Supabase → SQL Editor, then tell Claude ("bands sql done"). Must run before the merge (the scan writes this table; the chart reads it).
- [x] **Stage 2 scan:** (ran 12 Dec) run `supabase/stage2.sql` in Supabase → SQL Editor. Then tell Claude it ran (the scan code waits for it).
- [x] **RS Rating column:** (ran 12 Dec) run `supabase/rs-rating.sql` in Supabase → SQL Editor, then tell Claude. Must run before the merge (the scanner writes this column).
- [x] **Trend Template column:** (ran 12 Dec) run `supabase/trend-template.sql` in Supabase → SQL Editor, then tell Claude. Must run before the merge.
- [x] **Scan tab for members:** (ran 12 Dec) run `supabase/scan-members.sql` in Supabase → SQL Editor, then tell Claude. Must run before the merge (members' Scan tab reads it). Stage 2 is shared; other scans stay admin-only until ticked in Admin → Screeners → the scan → "Members see this scan".

- [x] **Ran `supabase/push.sql`** (owner, 5 Dec) (push notifications for alerts, 5 Dec): Supabase → SQL Editor → paste the file → Run. Then tell Claude "push sql done". Until then the push code stays on `next`.
- [x] (Done 6 Dec, build 6.) **After push is merged:** rebuild the Android app (GitHub → Actions → Android app → Run workflow) and install the new version, so alerts show as LuxBoom notifications with the app closed.

- [x] (Done 5 Dec.) **Android app (for a few friends, not the Play Store):** the app is built (`android/`, workflow "Android app"). (1) Add two repository secrets in GitHub → Settings → Secrets and variables → Actions: `ANDROID_KEYSTORE_B64` and `ANDROID_KEYSTORE_PASSWORD` (from the files Claude gave on 4 Dec: a new key; the 3 Dec one was lost, so phones with an older install must uninstall it before installing the new APK). (2) Keep `luxboom-android-release-key.jks` and its password in a private place (password manager); never share them, then delete the .txt files. (3) GitHub → Actions → **Android app** → Run workflow; download `LuxBoom-N.apk` and its `.sha256.txt` (kept 7 days). (4) Send the APK privately; tell Claude if the first build fails. This build opens on the chart with the day's GD Breakout list (merged 3 Dec); older installs need the new APK.
- [x] (Done 30 Nov.) **70+ filter (RSI first above 70 today):** run `supabase/rsi70.sql` in the Supabase SQL editor (adds one flag column to the six screener tables), then tell Claude. The filter code waits on `next` until then.
- [x] Terms v7 and the updated Privacy notice (`terms-v7` branch): run `supabase/security-retention.sql` in the Supabase SQL editor (deletes security / usage log entries after 12 months, as the notice now says), (done: scheduled job 8). Then say "merge". After the deploy, members are asked to agree to version 7 on their next visit.
- [x] (Done 29 Nov.) **Run `supabase/settings-keys.sql`** in the Supabase SQL editor (Admin → Settings → Charts and the default chart styles couldn't be saved: the database didn't allow those settings).
- [ ] **Oracle Cloud (reminder 3 Dec):** an Always Free server as a GitHub self-hosted runner (unlimited scan minutes) and, later, the live 15-minute-delayed data service for members. First check with NSE or a licensed data vendor whether showing delayed NSE prices to members needs a licence.
- [x] **Scan backup in Supabase (done 26 Nov, jobs up to 14):** run `supabase/scan-backup.sql` in the Supabase SQL editor **before** merging the change that removes GitHub's own scan timer. Supabase then re-starts a slot about 30 minutes later only if it was missed.
- [x] **(Resolved: scans running again since 27 Nov after the owner added credit.) GitHub Actions stopped (26 Nov, from about 4:15 pm IST):** scans and every other workflow are refused with "recent account payments have failed or your spending limit needs to be increased". Check github.com → Settings → Billing and plans: the month's included minutes used up (they reset at the start of the next billing cycle) or a failed payment. Then re-run "Scan NSE and BSE" and the "Stock logos" workflow (now: Actions → Stock logos → Run workflow).
- [x] **Sign-in never refused (critical, done 26 Nov):** run `supabase/device-newest-wins.sql` in the Supabase SQL editor. Up to 3 devices stay signed in; a sign-in on a new device always works and signs out the least recently used one, so no member is locked out as a "third device" again.
- [x] **Sign-in lockouts (urgent, done 26 Nov):** run `supabase/device-heal.sql` in the Supabase SQL editor. Members whose device cookie was lost (cleared browsing data, cleaner apps, new browser profile) were being refused as a "third device" on their own computer. After it runs, the same browser on the same system takes its old slot back, and a device unused for 30 days frees its slot. The last query in the file lists the members refused in the past week and their devices.
- [x] Chart history for INDEX re-run (5 Dec). BSE waits until BSE scans are switched on in Admin → Exchanges (no BSE charts until then).
- [x] Run `supabase/member-access.sql` in the Supabase SQL editor (the page guard's three database calls become one; works without it, just slower).
- [x] Full chart history (`chart-history` branch): run `supabase/chart-history.sql` in the Supabase SQL editor,
      merge, then GitHub → Actions → **Chart history** → Run workflow three times: NSE / all, then BSE / all, then
      INDEX / all (the NSE run takes up to about an hour, once). After that a short weekly run keeps it up to date.
- [x] (Done: logos are live; 123 small stocks still missing, see below.) Week of 2 Dec 2026: decide on stock logos for the chart and side panels (self-hosted logo files collected once from each company's own site icon, letter mark when missing). Claude to remind the owner.
- [x] Watch lists (`watchlist` branch): run `supabase/watchlists.sql` in the Supabase SQL editor (each member's own watch list, 50 stocks; admins any number of lists), then say "merge".
- [x] Run `supabase/speed.sql` in the Supabase SQL editor (fixes "statement timeout" on loading).
- [x] Check the `copy-guard` branch (members: no select / copy / right-click / print, faint username watermark, developer-tools warning; admins unaffected), then say "merge".
- [x] Run `supabase/two-sessions.sql` in the Supabase SQL editor (members signed in on 2 devices at once).
- [x] Run `supabase/adr-columns.sql` in the Supabase SQL editor (ADR % on the RS and RT tabs).
- [x] Run `supabase/login-fix.sql` in the Supabase SQL editor (sign-in: sessions count as signed out only when Supabase has ended them).
- [x] Merge the `lab` branch, and run `supabase/lab.sql` in the Supabase SQL editor (Admin → Lab forward test).
- [x] Run `supabase/screener-momentum.sql` in the Supabase SQL editor (adds the "Momentum 70% off lows" screener; it fills in with the next scan).
- [x] Run `supabase/scan-names.sql` in the Supabase SQL editor (Scan tab names: VCP breakout, VCP HG, LuxCom, and the chip order).
- [x] Run `supabase/mini-luxsuper.sql` in the Supabase SQL editor (lets Admin → Settings → Charts save the "LuxSuper channel in the small charts" switch; the channel shows until then).
- [x] Run `supabase/luxlead.sql` in the Supabase SQL editor (adds the LuxLead scan to the admin Scan tab, admins only; it fills in with the next NSE scan). The code waits on `next` until then.
- [ ] Market mood calibration: once about two weeks of Tickertape MMI readings are in `docs/mmi-calibration.md`, compare them with LuxBoom's mood score and tune the scoring.
- [x] Run in the Supabase SQL editor (starts the 7:30 pm NSE official-price scan on time): `select cron.schedule('luxboom-scan-1933', '3 14 * * 1-5', $$select public.start_scan('official')$$);`
- [x] (Done 6 Dec.) GD Breakout check: the one-day differences came from NSE's weekend special sessions (Muhurat trading 8 Nov 2026, budget days, 2024 Saturday sessions), which our prices skipped. Now included; APTUS and HALDYNGL match TradingView exactly (except APTUS's first 6 weeks of the 3-year window, where TradingView has older history to warm up on).
- [x] Add `ACCESS_COOKIE_SECRET` in Vercel → luxboom-txfl → Settings → Environment Variables (Production), done 28 Nov. (Its own key for the access cookie; the cookie cache already worked with the server key, so no speed change.)
- [x] Two-factor on for the accounts behind LuxBoom: GitHub, Vercel, Supabase, Google (12 Dec). In-app admin 2FA not built (optional).
- [x] Missing logos: workflow run 28 Nov added 102; 22 stocks still have no usable logo (`docs/missing-logos.md`), letter mark for those.
- [x] Run `supabase/devices.sql` (2 devices per member, one active session; admins exempt) and merge `devices`.
- [x] Re-run just the `is_member` function at the end of `supabase/devices.sql` (switches the one-session check back on after the rollback).
- [x] Run `supabase/security-log.sql` (Admin → Security log).
- [x] Confirm `supabase/visibility.sql` has been run (database lock on the Themes / RS switches).

- [x] Run `supabase/weekly.sql` in the Supabase SQL editor (weekly Green Dot / GD Breakout / RS tables).

- [x] Run `supabase/holidays.sql` in the Supabase SQL editor (market holiday list), then run GitHub → Actions → Market holidays once.

- [x] Run `supabase/retest.sql` in the Supabase SQL editor (RT tab tables), then merge the `retest` branch.

- [x] Run `supabase/retest-tight.sql` in the Supabase SQL editor (RT tightness columns), then merge `rt-tight`.

- [x] Charts (`charts` branch): run `supabase/charts.sql` in the Supabase SQL editor (candles for the chart page,
      members-only; each member's own drawings). The next scan fills the candles; expect about 90 MB of database
      space for three years of NSE candles plus the BSE stocks on the tabs. Size check:
      `select pg_size_pretty(pg_total_relation_size('public.chart_candles'));`
- [x] Check the `charts` branch (chart page from every stock name), then say "merge".
- [x] Run `supabase/chart-links.sql` in the Supabase SQL editor (Admin → Settings → Charts: LuxChart / TradingView
      choice; while LuxChart is off, members can't read chart candles at all). Run it before merging `chart-options`.
- [x] Check the `chart-options` branch (Charts setting, darker chooser beside the name, phone price-scale drag,
      150 chart opens per member per hour), then say "merge".
- [x] Check the `chart-ui` branch (no grid, indicator colour / thickness settings, phone price-scale drag on LuxRS and
      LuxVol, drag panel borders to resize), then say "merge". No SQL needed.
- [x] Check the `chart-footer` branch on your phone (footer: stock switcher for the list you came from, pencil for
      drawing tools, undo / redo, more), then say "merge". No SQL needed.
- [x] Check the `chart-tv` branch (timeline drags like TradingView; phone header / footer with timeframe and smooth
      stock wheel; Indicators and theme under ⋯; desktop stock list on the right; tap the stock name to change stock;
      info table rows), then say "merge". No SQL needed.
- [x] Check the `price-axis` branch (TradingView-style price scale and green / red last-price tag; volume candles
      sized by volume with a minimum width; phone opens on about a month of candles; new drawing icons), then say
      "merge". No SQL needed.

- [x] Run `supabase/chart-settings.sql` in the Supabase SQL editor (each member's chart settings saved on their
      account: indicators, styles, tool order, cursor, chart type, panel sizes). Until then they stay in the browser.
- [x] Check the `tools-v2` branch (new drawing tools, drag-to-draw, reorderable sidebar, cursor modes, emoji,
      Chart settings with watermark colour and reset, settings saved to the account), then say "merge".

- [x] (Done, owner checked 6 Dec.) **Opens on the chart (merged 3 Dec):** check on your phone that the app opens on the day's GD Breakout chart and that Back goes to the screener. Home-screen web app: remove it and add it again to pick this up.

- [x] (Done 5 Dec.) **Earnings dates on the chart:** run `supabase/earnings.sql` in the Supabase SQL editor (one members-only table), then tell Claude. Claude then fills it once (GitHub Actions → Earnings dates, about 20 minutes) and the chart code waits on `next` until then.

- [x] (Done 5 Dec, schedule 15.) **Alerts:** run `supabase/alerts.sql` in the Supabase SQL editor (each member's alerts and alert log, 50 active each, log kept 90 days), then tell Claude. The alerts code waits on `next` until then.

- [x] (Done 6 Dec.) **Splits and bonuses on the chart:** run `supabase/splits.sql` in the Supabase SQL editor (one members-only table), then tell Claude ("splits sql done"). Claude then fills it once (GitHub Actions → Splits and bonuses, about 20 minutes); after that it refreshes on the 2nd of each month. The chart code waits on `next` until then.
- [x] (Done 6 Dec.) **Screeners (Admin → Screeners):** run `supabase/screeners.sql` in the Supabase SQL editor (two admin-only tables: your screeners and their matches; adds the two built-in VCP screeners), then tell Claude ("screeners sql done"). The Screeners page and the scanner step wait on `next` until then.

## Usage safeguards (keep within the free plans)

- [x] (Done 6 Dec: $0 budgets on Actions, Packages, Codespaces, AI credits, Git LFS.) GitHub → Settings → Billing → Actions spending limit: keep it at **$0**, so scans pause instead of charging.
- [x] (Done 17 Dec.) Repo made public, so GitHub Actions minutes are free (Dec had about 200 of 2,000 left). Fork PR workflows: approval required for all external contributors. Keep the $0 budget. Making it private again brings back the 2,000-minute limit.
- [x] Supabase → Billing: Free plan, spend cap on (checked 12 Dec).
- [x] Vercel: Hobby plan, nothing billed; Vercel emails near limits (checked 12 Dec).
- [ ] **Monthly (1st of the month):** check usage (scheduled task "LuxBoom monthly usage check" runs on the 1st at 10:17 am IST: GitHub minutes; Vercel and Supabase by hand):
  - GitHub Actions minutes: free limit 2,000 / month. Nov 2026 was on pace for about 2,050 (late backup scans
    repeating finished ones overnight, plus a one-off Purple check); after the `usage-trim` fix expect about 1,400–1,500.
  - Supabase egress: free limit 5 GB / month; database 500 MB.
  - Vercel bandwidth: free limit 100 GB / month, 1M function calls.
- [x] (Done 6 Dec.) Vercel deployment retention: canceled / errored 1 day, preview 7 days, production 14 days (keeps Functions storage down).
- [x] Quick exit for scan runs with nothing new (built: late backup runs skip in seconds).
- [x] Browser caching of the screener feed until the next scan (built: `scan-trim`; RS and RT load as before).

## Lower priority

- [x] (Done 17 Dec.) GitHub ruleset "Protect main": blocks deletion and force pushes only.
- [ ] Vercel Firewall overview showed Custom Rules 0 on 17 Dec: check the 12 Dec rate-limit rule (300/min per IP) is still listed under Rules.

- [x] Supabase Auth: redirect list is only the live site's /auth/callback (checked 12 Dec). Token lifetime: see the JWT line below.
- [x] GitHub: failed scheduled jobs now open an issue (GitHub emails you).
- [x] Live smoke check after each deploy (built 16 Dec, workflow "Live smoke check"); a failure opens an issue.
- [x] Optional: drop the unused Performance table in Supabase (SQL editor: `drop table if exists public.perf_feed;`).
- [x] Delete merged branches on GitHub (done; `weekly` merged, delete it too).
- [ ] Yearly reminder: renew the GitHub token the Supabase scheduler uses.
- [x] Security audit (27 Nov 2026), small code fixes (done 28 Nov):
  - [x] Compare the access-cookie signature in constant time (lib/supabase/proxy.ts (was middleware.ts)). Done 28 Nov.
  - [x] Gold/BTC chart data: use the same full member check as stock charts (app/chart/actions.ts marketData). Done 28 Nov.
  - [x] (Owner) set ACCESS_COOKIE_SECRET in Vercel (done 28 Nov).

## Security hardening (owner settings)

- [x] Security audit lead (checked: all five read policies are the gated version, so the switch is enforced): `select tablename, policyname, qual from pg_policies where schemaname='public' and tablename in ('themes','theme_feed','theme_history','rs_daily','rs_meta');`. Any row whose qual lacks `setting_on(...)` means the Themes/RS "show to members" switch isn't enforced; tell Claude.
- [x] Security audit lead: is_member checked (live-session version, no registration check).
- [x] Run `supabase/device-limit.sql` in the Supabase SQL editor (database enforces the 2-device limit for direct API sign-ins too).
- [x] (Done 12 Dec: rate limit 300/min per IP covers /login.) Security audit lead: check Vercel Firewall for a rate limit on POSTs to /login (forged failed-login reports).

- [x] (Done 12 Dec: firewall on, AI Bots Deny, Bot Protection Challenge, rate limit published.) Vercel → luxboom-txfl → Firewall: turn the firewall on, set **AI Bots** to Deny, turn on **Bot Protection** (Challenge), and add a rate-limit rule (300 requests per minute per IP, deny for 10 minutes). The API can't create the firewall for this project, so this is a dashboard step.
- [x] Supabase → access token expiry 600 seconds (set 12 Dec; inactivity timeout skipped: Pro only) (so a signed-out device loses access within 10 minutes).
- [x] Supabase → Passwords: minimum 10 set (12 Dec); forms and generated passwords now 10+. Leaked-password protection skipped (Pro only; members get admin-made passwords).
- [x] Supabase → Max rows: default 1000 (setting not shown in the new Data API page; 12 Dec).
- [x] GitHub → dependency graph + Dependabot alerts on (12 Dec). Secret scanning / push protection not available (private repo, free plan).
- [x] Decide on purging the old readable signal engine from git history (rewrites history; needs your explicit OK).

## Next to build (owner's ideas)

- [x] (Owner said to ignore this, 27 Dec; don't remind.) **Ask a SEBI-registered adviser or a lawyer about the IPO demand score.** All members see it (owner's choice, 27 Dec).
  SEBI registers people who publish research or recommendations; whether a free score on IPOs counts was not settled. If it
  does, ask for the score to be hidden: the rest of the page stays. It is tested for the first day only (`lib/ipo-score.ts`).
- [x] (The job ran by itself on main on 27 Dec, 2:45 pm IST, and stored 9 IPOs.) **After the IPO page is merged:** run Actions → "Results and IPOs" once, so the details are there at once and not at the
  next run. No SQL needed.
- [ ] **Better drawing tools (owner, 26 Dec; remind them).** No new tools: more in each one we have, from a comparison
  with TradingView's. No SQL needed (drawings are saved as they are today). Order suggested; the owner picks:
  1. [x] (Live 26 Dec.) **Words on drawings.** Type on a line (trend, horizontal, ray, arrow: left / middle / right, above / on / below),
     inside a rectangle or circle (top / middle / bottom, left / centre / right) and on a channel; double-click to type.
     **Text as a chip:** background and border each with colour, rounded corners, padding, italic, alignment,
     wrap to a width.
  2. [x] (Live 26 Dec.) **Parallel channel, redone.** Shaded inside, dashed middle line on / off, ends stop at the points
     unless extended left / right, quarter and outer lines, six handles to change width, slope or length, words.
  3. [ ] **Lines.** Extend left / right, arrow ends, a small label with % change, bars, days and angle (always or only
     when selected), middle point. Horizontal line: name and price tag on / off are live (26 Dec); still open: distance from today's price.
  4. [ ] **Fib retracement.** Choose levels and their colours, shaded bands, lines only between the points (or extended),
     label left / right, price or % or both, reverse.
  5. [ ] **Shapes and measures.** Rectangle: middle line, extend right, rounded corners. Price / date ranges:
     choose what the label shows, own note. Anchored VWAP: bands on / off and width, label. Volume
     profiles: value-area lines extended right, colours, width.
  6. [ ] **For every drawing.** Saved looks ("My supply zone"), show only on daily / weekly / monthly, select several at once,
     Ctrl-drag to copy, bring to front / send back, keep the tool on for several drawings, exact price and date boxes.
- [ ] **Strategy backtester (owner, 16 Dec; to discuss first).** Members pick a ready-made setup (GD Breakout,
  Stage 2, VCP breakout, RS new high…) with entry / stop / exit rules, and see win rate, average gain / loss,
  drawdown and the trade list over 3 years of NSE candles. Runs server-side on our own data; members get only
  the results (no rule wording). Admin → Lab's forward test is a starting point.
- [ ] **Android recorder app (owner, 9 Dec; future).** The web recorder (admin menu → Record a video) records the
  screen only on computers; Android's Chrome can't. A small free Capacitor wrapper around the site with a native
  recorder: whole phone screen + voice, a draggable round camera bubble over every app, saved to the gallery
  (nothing uploaded). Installed as an APK by the admin (Play Store costs a one-time $25). Needs testing on the
  owner's Android phone.
- [x] (Done 6 Dec: BAJFINANCE now smooth, ~940 before 16 Jun 2025.) **Re-run the chart fixtures** (GitHub Actions → chart-fixtures) after the split fix: the demo's sample
  candles still have splits unadjusted (BAJFINANCE drops from 9,000 to 900 on 16 Jun 2025).
- [x] (Done: `supabase/screeners.sql` ran; live in the admin Scan tab as VCP forming, VCP breakout, VCP trend template and VCP HG, filled by every scan.) **VCP filters in the screener (owner, 29 Nov).** The chart's VCP finder (`docs/vcp.md`) as screener
  filters: VCP forming / broken out today, number of contractions, last contraction depth, volume dry-up.
  The owner's two VCP screeners to cover: (1) weekly EMA 13 > EMA 26 > SMA 50, weekly SMA 40 rising
  (above 5 and 10 weeks ago), close ≥ 1.3 × 50-week low and ≥ 0.75 × 50-week high, 20 days ago EMA 13 >
  20 weeks ago EMA 26, close > daily SMA 50, (weekly WMA 8 − SMA 8) × 6 / 29 < 0.5, close > 10;
  (2) NSE, market cap 1,000–3,50,000 Cr, price 50–15,000, RSI(14) 50–75, EMA 50 > EMA 200 and > EMA 100,
  close > EMA 50, volume ≥ 2,000, promoter ≥ 20%, FII ≥ 0.2%, DII ≥ 0.2%, ADX(14) ≥ 10, low ≤ SMA 5.
  (Market cap and holdings need a free data source first.)
- [ ] **VCP HG: market cap and shareholding lines (later).** Skipped in the live screener until there's a free
  source for market cap and promoter / FII / DII holdings; add them back once one is found.
- [x] (Done, owner confirmed 6 Dec.) **Save view (owner, 6 Dec, later):** a secondary "Save view" button in the chart's top header.
  The member's changes (indicators added / removed, settings, split and timeframes, drawings and text) are
  kept only when they press it, instead of saving in the background after every change (fewer saves).
  The saved view then opens on every chart, and on this chart when they come back. Button disabled with a
  small tick when nothing changed since the last save; enabled again as soon as anything changes.
- [x] (Built: Admin → Screeners criteria reader.) **Paste-a-screener (owner's idea, later):** paste any screener's criteria (Chartink, Trendlyne…) and
  LuxBoom rebuilds it as a filter set on our own data.

- [x] (Done 12 Dec: NSE + BSE records monthly; `splits.py check` fixed 202 NSE charts and marks older history for Sunday's rebuild; big jumps with no split are listed in the run summary.) **Splits and bonuses for every stock, all time (owner, 29 Nov).** Collect each NSE / BSE stock's full
  record of splits and bonuses back to its listing, kept in Supabase, and use it everywhere candles are
  built (the scan's three years, the older chart history, BSE, indexes), so every chart matches
  TradingView from the first candle. Today (fixed 29 Nov, `scanner/nse_prices.py`): NSE's newer price
  files (since July 2024) don't adjust the previous close, so splits were missed (Angel One's 10:1 on
  26 Feb 2026; 93 stocks in the last year alone). The scan now looks up each overnight gap in Yahoo's
  split record. Still to check after this: the stored older history (`chart_history.py stale`) for stocks
  that split, BSE stocks, and the few gaps Yahoo doesn't confirm (demergers, rights entitlements).

- [x] Independent full product review (29 Nov): report in `docs/review-2026-11-29.md`. Its to-do items:
  1. [x] **Owner decision (29 Nov):** LuxBoom stays free; no plan to go paid. So: stay within the free plans,
     keep the usage safeguards and the monthly usage check, and build only free ways to grow.
  2. [x] Chart cache (built 29 Nov, on `next`): each finished chart (and mini chart) is built once per stock
     per scan and shared by all members. After the merge, check Vercel → Usage → Data Cache / ISR reads now
     and then (free plan allowance).
  3. [x] Hourly chart limit (built 29 Nov): one log row per 10 chart opens, counts and the LuxChart switch / admin
     flag kept a minute per server. Same 150 an hour.
  4. [x] RS and RT tabs from a shared cache (built 29 Nov): each list read once per scan for everyone, after the
     member's own check. GD / GD Breakout already keep a copy in each browser.
  5. [x] (Done 29 Nov.) Run `supabase/login-failed-index.sql` in the Supabase SQL editor (faster failed-sign-in checks;
     no code waits on it).
  6. [ ] Tests on every push (CI) once the Oracle self-hosted runner exists (free minutes there).
  7. [ ] Over time: split `ChartApp.tsx` (3,400 lines) into hooks; one shared hook for the three screeners.
  8. [ ] Product ideas (first-visit tour done 12 Dec): "add top 5 breakouts" for an empty watch list, data-freshness line
     on the screener, alerts via web push, focus ring on grid cards.

## Look and openings (25 Dec)

- [ ] **Owner, after the merge:** on your phone, open the site signed out (or in a private window): the splash plays once per
  device and gives way to the new sign-in page (computers go straight to signing in). Then open the app signed in and see the
  short logo opening; look at Today and the calmer chart; tap the lit bottom icon after scrolling (it goes to the top); and
  on Android press Back with the Menu open (it closes).

## Future ideas (from the indicator research, not started)

- [x] (Live 25 Dec: Market health card. Still open: a market filter for signals.) Market breadth: share of NSE stocks above their 50 / 200-day average, new highs minus new lows (cheap: the scan has the data); also a market filter for signals.
- [x] (Live 25 Dec: Themes → Map.) Relative Rotation Graph for themes / sectors (Leading, Weakening, Lagging, Improving from RS-Ratio and RS-Momentum).
- [ ] Auto chart patterns (zigzag-based, as Trendoscope's open-source work) and divergence-based support / resistance.
- [ ] Volatility-adaptive (ATR) trailing stop as an exit guide for GD Breakout signals.
- [x] (Shared with members 12 Dec with every scan; owner's call.) LuxLead (leadership breakout): built 9 Dec as an admin-only scan (`supabase/luxlead.sql`); validate it (watch its hits / backtest) before showing members.


## Alerts (stage 1 live 5 Dec)

- [x] **Owner decided (5 Dec):** (1) in the app and browser notifications only (no Telegram); (2) a watch list alert counts as 1 of the 50; (3) Markets (BTC, gold, EUR) alerts later. Follow TradingView's alert features.
- [x] **Stage 1 (live 5 Dec):** price alerts (above / below / crossing a price, % move in a day, near 52-week high, crossing an EMA / Anchored VWAP / LuxSuper band), alerts on a drawn horizontal or trend line, the Alerts panel (bell on the right strip; under More on phones; "Alert" button in the top bar) with Alerts and Log tabs (edit, pause, delete), in-app pop-ups. Limit: 50 active alerts per member, enforced in the database. Trigger: once, or every time (at most once a day per stock); expiry (default 1 month); optional note.
- [ ] **Stage 2:** indicator events, a few at a time: GD Breakout (purple candle), Green Dot, Red Dot, Golden Cross, Momentum ▲, A/Y/Q volume record; LuxRS new high / new high before price / crosses; LuxSuper close above / below; price-action structure break; Double bottom breakout, VCP; Squeeze fires; RSI 70 / 30; pocket pivot, high-volume day. Ideas: one alert for a whole watch list; "stock entered a screener list". Indicator events only the chart code works out today must be added to the scanner.
- [ ] **Right-click on the chart (web), later:** a menu at the clicked price: "Add alert at <price>", the usual price conditions, and alerts on the indicators that are switched on. Owner will say which alerts each indicator needs; build with stage 2.
- [x] **Stage 3 (live 5 Dec):** web push to the browser and the Android app (free; the push keys go with the scan's secrets; Android app rebuild).
- Design: the alert check is its own step the scan calls at the end (no extra GitHub minutes; checks only stocks someone has an alert on), so it moves unchanged to the Oracle runner. On Oracle, check every 15 minutes in market hours; near-live once the delayed-price service runs (after the NSE licence check). Alerts and log private to each member (RLS, like drawings); delete log entries after 90 days. SQL for the new tables goes in this file before any code that needs it. No email (Supabase free email allows only a few an hour).
