# Notes for Claude

- When the owner asks for pending tasks, read back everything open in `docs/PENDING.md`, including the
  usage safeguards and the monthly usage check. Add new owner actions there as they come up, and tick
  items off once the owner confirms them.
- Never sign members out, or send them away from their page, because of an update (new Terms or Privacy,
  new settings, new features, database changes). Ask for anything they must agree to or fill in with a
  pop-up over the page they are on, and let them carry on. Only a genuine security reason (a stolen or
  removed login) may end a session.
- Never redirect from the browser to /welcome or /login (tests/unit/no-redirect-loops.spec.ts checks it).
  The middleware decides where a member belongs; a second decision in the page can disagree with it and
  bounce members between two pages forever (the Terms loop of 26 Nov 2026).
