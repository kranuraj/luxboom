---
name: usage-check
description: Check LuxBoom's free-plan usage - GitHub Actions minutes, Vercel, Supabase - and warn before anything runs out. Use when the owner asks about usage, limits or costs, on the monthly check (docs/PENDING.md), and before starting heavy one-off jobs.
---

# Usage check (everything must stay free)

Limits that matter: GitHub Actions 2,000 minutes a month (private repo; the Actions budget is $0, so
work stops when they run out), Vercel Hobby (about 4 hours of server CPU, 1M function calls, 100 GB data),
Supabase free plan (database size, egress).

## GitHub Actions minutes this month
```bash
gh api --paginate "repos/kranuraj/luxboom/actions/runs?created=>=$(date +%Y-%m-01)&per_page=100" \
  -q '.workflow_runs[]|[.name,.conclusion,.run_started_at,.updated_at]|@tsv'
```
Sum minutes per workflow (rounded up per run). Report the total against 2,000, the top workflows, and the
projected month-end total from the daily rate. Expected: about 800-1,100 a month (scans about 60 a day;
GitHub's own timer is off, Supabase starts and backs up the scans).

- Above 70% before the 20th: warn the owner and name what to postpone.
- Recent runs refused with "spending limit": minutes are used up; scans have stopped. Tell the owner at
  once and offer the options (wait for reset, a small temporary budget, a self-hosted runner).

## Vercel
Use the Vercel MCP (project `luxboom-txfl`, team from `list_teams`): `get_runtime_errors` (last 24 h) and,
if available, usage or billing tools. Server CPU is the tightest free limit.

## Before heavy one-off jobs
Chart history, logo collection, backtests and diagnostics cost tens of minutes each: run them once, early in
the month, never repeatedly, and say what they will cost first.
