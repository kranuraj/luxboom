# LuxBoom screener

A free, invite-only web screener for LuxBoom signals on NSE and BSE. Members see Green Dot and Purple Diamond stocks, newest first, with the EMA order (10, 20, 50, 200) for each one.

Built with Next.js, Supabase and Vercel, all on free plans.

## Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no Supabase keys the app runs in **demo mode**: sample data, no login, admin actions off.

## Connect Supabase (login, approvals, real data)

1. Create a free project at https://supabase.com.
2. In **SQL Editor**, run `supabase/schema.sql`, then `supabase/hardening.sql`.
3. In **Authentication → URL Configuration**, set Site URL to your Vercel URL and add `https://<your-site>/auth/callback` to Redirect URLs.
4. In **Authentication → Sign In / Providers**, keep the **Email** provider on and turn **Allow new users to sign up** off. Members are created by the admin; nobody signs themselves up.
5. Copy `.env.example` to `.env.local` and fill in the Project URL and anon key from **Project Settings → API**.
6. Create your own account in **Authentication → Users → Add user**, then make it admin in the SQL Editor:
   ```sql
   update public.profiles set is_admin = true, status = 'approved' where email = 'you@example.com';
   ```

## Deploy on Vercel

Import the repo in Vercel, add the two `NEXT_PUBLIC_SUPABASE_*` variables and `SUPABASE_SERVICE_ROLE_KEY`, and deploy. The free Hobby plan is for non-commercial use, which fits while the screener stays free.

## How members get access

- The admin creates each login at `/admin` (see Member logins below), and can remove, restore or set an expiry date.
- Accounts that sign themselves up through the public API land in Removed and see nothing.
- Database rules block removed and expired accounts from reading any signal data.

## Data

The scheduled job (not in this repo) writes to two tables:

- `signals`: one row per stock, signal type (`green_dot` or `breakout`) and date, with dot shade, EMA order (`'10,20,50,200'`, highest first), close and volume ÷ average.
- `feed_meta`: last update time per exchange and whether it is `provisional` (intraday) or `confirmed` (after the close).

The site only reads these tables. Refreshing the page never fetches market data directly, and members can refresh once every 5 minutes.

## Security notes

- The signal engine is stored encrypted in `scanner/engine.enc`. The scanner unlocks it with the `LUXBOOM_ENGINE_KEY` GitHub secret; keep a copy of that key in your password manager. To edit the engine: `LUXBOOM_ENGINE_KEY=... python scanner/engine_tool.py decrypt scanner/engine.enc > scanner/signals.py`, change it, then `... encrypt scanner/signals.py`. `signals.py` is git-ignored and must never be committed.
- `supabase/hardening.sql` tightens database permissions; run it after `schema.sql`.
- The browser only ever sees the publishable key. The secret key is in GitHub Actions secrets (given only to the steps that use it) and in Vercel for the admin's server actions.
- Scripts run only with a per-request nonce (Content Security Policy set in the middleware, `lib/csp.ts`); no inline or third-party scripts.
- Changing a password needs the current one (except on a temporary password or right after an email-link sign-in) and signs out other devices. Admin password resets and username changes sign the member out everywhere. Run `supabase/security-2.sql` for this.
- The cached access state (`lb_access`) is signed, and only an approved state is cached.

## Testing

`npm run test:e2e` runs the Playwright end-to-end suite against two local servers (a demo production build and a dev server with a stubbed Supabase). See `.claude/skills/e2e-test/SKILL.md`.

## Member logins

The admin creates logins in Admin → People → Add member: a username (the member's TradingView
username), a temporary password and an optional expiry date, then copies the details in one tap.
Members choose their own password at first sign-in; name is optional. The admin can also sign in
with an email link. Usernames map to internal addresses under `members.luxboom.app`; no email is
ever sent to members.

- Run `supabase/usernames.sql` once.
- Add `SUPABASE_SERVICE_ROLE_KEY` (the Supabase secret key) to the Vercel project's environment
  variables. It's used only by admin actions on the server, after the admin check.
- In Supabase → Authentication, turn off "Allow new users to sign up" (admin-created logins still work).
- Locked out of the admin account? In the SQL editor:
  `update auth.users set encrypted_password = extensions.crypt('NEW-PASSWORD', extensions.gen_salt('bf')) where email = 'you@example.com';`
