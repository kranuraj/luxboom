# Owner to-do list

The things only the owner can do (in Supabase, Vercel, GitHub). When the owner asks
"what are the pending tasks", read this whole list back, and tick items off here once
they confirm them.

## Needed now

- [ ] Add `ACCESS_COOKIE_SECRET` in Vercel → luxboom-txfl → Settings → Environment Variables (Production), a long random value, then redeploy.
- [ ] Turn on two-factor login for the admin account.
- [ ] Run `supabase/devices.sql` in the Supabase SQL editor (2 devices per member, one active session; admins exempt), then merge `devices`.
- [x] Run `supabase/security-log.sql` (Admin → Security log).
- [x] Confirm `supabase/visibility.sql` has been run (database lock on the Themes / RS switches).

- [x] Run `supabase/weekly.sql` in the Supabase SQL editor (weekly Green Dot / GD Breakout / RS tables).

- [x] Run `supabase/holidays.sql` in the Supabase SQL editor (market holiday list), then run GitHub → Actions → Market holidays once.

- [x] Run `supabase/retest.sql` in the Supabase SQL editor (RT tab tables), then merge the `retest` branch.

- [x] Run `supabase/retest-tight.sql` in the Supabase SQL editor (RT tightness columns), then merge `rt-tight`.

## Usage safeguards (keep within the free plans)

- [ ] GitHub → Settings → Billing → Actions spending limit: keep it at **$0**, so scans pause instead of charging.
- [ ] Supabase → Billing: keep **Spend cap** on.
- [ ] Vercel → Settings → Usage: turn on usage alert emails.
- [ ] **Monthly (1st of the month):** check usage:
  - GitHub Actions minutes: free limit 2,000 / month; expected about 1,300.
  - Supabase egress: free limit 5 GB / month; database 500 MB.
  - Vercel bandwidth: free limit 100 GB / month, 1M function calls.
- [ ] If LuxBoom becomes paid / commercial: move Vercel to Pro ($20/month). Hobby is non-commercial only.
- [ ] Decide whether to build the two usage fixes: browser caching of screener / theme / RS data until the next scan, and quick exit for scan runs with nothing new.

## Lower priority

- [ ] Supabase Auth: limit the redirect list to the live site; token lifetime about 600 seconds.
- [ ] GitHub: turn on email alerts for failed workflow runs.
- [ ] Optional: drop the unused Performance table in Supabase (SQL editor: `drop table if exists public.perf_feed;`).
- [x] Delete merged branches on GitHub (done; `weekly` merged, delete it too).
- [ ] Yearly reminder: renew the GitHub token the Supabase scheduler uses.
