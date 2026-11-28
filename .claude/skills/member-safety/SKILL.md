---
name: member-safety
description: Checklist before any change to sign-in, Terms, middleware, access checks, session or device limits, or anything that runs on every page load - so members are never locked out, looped or signed out. Use before building and again before asking the owner to merge such a change.
---

# Member safety checklist

Lessons from 26 November 2026 (redirect loop, Terms scroll, device lockouts). Check every item:

1. **No redirects from the browser** to /welcome or /login (`tests/unit/no-redirect-loops.spec.ts`).
   Only the middleware decides where a member belongs.
2. **Never sign members out because of an update** (new Terms, settings, features, database changes).
   Ask for anything they must accept in a pop-up over the page they are on. Only a real security reason
   (stolen or removed login) may end a session.
3. **Sign-in is never refused** for a member's own device: up to 3 devices, the newest sign-in wins.
4. **Pages left open across a deploy** must recover by themselves (stale server actions reload once,
   at most every 10 minutes, never in a loop).
5. **Pop-ups members must finish** (Terms) scroll to the end on old phones and in-app browsers: vh
   fallbacks before dvh, the whole pop-up scrollable as a safety net. Test with touch, not only the mouse.
6. **The demo build cannot sign in**: for anything that depends on a real session, simulate what the
   middleware sends (for the Terms pop-up, the `x-lb-terms: 1` request header) and say plainly what could
   not be tested with a real member.
7. **Before asking to merge**: run the full suite, then say which real-member checks the owner should
   do after the deploy (sign in on phone and desktop, open a chart, accept Terms if changed).
