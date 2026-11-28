---
name: sql-change
description: Make a database change for LuxBoom safely - write the SQL file, make it safe to run twice, add it to docs/PENDING.md, and hold the code that needs it until the owner confirms it ran. Use whenever a change needs new tables, columns, functions, policies or cron jobs in Supabase.
---

# Database changes (Supabase)

The owner runs SQL by hand in the Supabase SQL editor; Claude cannot. So:

1. **One file per change** in `supabase/` with a short top comment in plain words: what it changes, why,
   and "Safe to run again."
2. **Safe to run twice**: `create or replace function`, `create table if not exists`,
   `add column if not exists`, `drop policy if exists` before `create policy`, `cron.schedule` with a
   fixed job name (it replaces the old one).
3. **Members-only data** follows the existing pattern: RLS on, `public.is_member()` in policies,
   drawings and personal data private to each member; functions `security definer set search_path = ''`
   and `revoke all ... from public, anon, authenticated` unless members must call them.
4. **Never break what is live**: the code must keep working before the SQL is run (check for the missing
   function / column and fall back), or the code waits on `next` until the owner confirms.
5. **Tell the owner**: add an unchecked item to `docs/PENDING.md` naming the file, and give the GitHub link
   to the file plus the raw link. Tick it off only when the owner confirms it ran (they often reply with
   the editor's result, e.g. "schedule 14").
6. Never put keys or tokens in SQL files; they go in Supabase Vault.
