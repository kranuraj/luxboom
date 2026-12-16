---
name: release
description: Publish LuxBoom - merge the next branch into main, wait for the Vercel deploy and check the live site. Use only when the owner says "merge" (or "publish"); never merge on your own.
---

# Releasing LuxBoom

Work happens on `next`; `main` is what Vercel deploys. Merge only after the owner says "merge".

## Before merging
1. `git status` is clean and `next` is pushed.
2. Tests pass on `next`: `npm run test:unit` and `npx playwright test --trace off` (then `git checkout tsconfig.json`).
3. Any SQL the change needs is listed in `docs/PENDING.md` **and the owner has confirmed it ran** (see the
   `sql-change` skill). Never merge code that depends on SQL that hasn't been run.
4. Indian market hours (9:15 am - 3:30 pm IST, weekdays): say so if the change touches pages members keep
   open (chart, screener). Each deploy changes server action ids; a page left open gets one stale
   request before it reloads. Batch changes rather than merging many times a day.

5. If the release changes what a chart holds (a new pattern, indicator or payload field), bump `PAYLOAD`
   in `lib/chart/build.ts`, or members get cached charts without it until the next scan. Don't bump it
   otherwise: every bump makes each stock's first open rebuild (a few seconds).

## Merge and deploy
```bash
git checkout -q main && git pull -q --ff-only
git merge -q --no-ff next -m "Merge next: <one line of what changed>"   # with the session trailer lines
git -c push.negotiate=true push -q origin main
git checkout -q next
```
Then wait for Vercel: poll `gh api repos/kranuraj/luxboom/commits/<sha>/status -q .state` until
`success` or `failure` (about 2 minutes). On `failure`, read the build log and tell the owner at once.

## After deploying
- The "Live smoke check" workflow runs by itself after the deploy (sign-in page, screener, chart, security headers); check it passed (`gh api "repos/kranuraj/luxboom/actions/workflows/smoke.yml/runs?per_page=1"`). A failure opens a GitHub issue.
- Check the live error log (Vercel MCP `get_runtime_errors` for project `luxboom-txfl`, last 30 min).
- Tell the owner in plain words what is now live and whether members need to refresh.
