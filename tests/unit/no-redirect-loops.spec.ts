// Members agree to new Terms in a pop-up over the page they're on. A page that also sent them to
// /welcome bounced them between the two pages every second (26 Nov 2026), so no client code may
// navigate to /welcome or /login by itself, except the Terms pop-up's own buttons.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?|jsx?)$/.test(f) ? [p] : [];
  });
}

test("no page sends members to /welcome or /login from the browser (redirect loops)", () => {
  const offenders: string[] = [];
  for (const f of [...files("components"), ...files("app"), ...files("lib")]) {
    // Only after the member presses a button: the Terms pop-up, and signing in again after a new password.
    if (f.endsWith("TermsGate.tsx") || f.endsWith("SetPasswordForm.tsx")) continue;
    const src = readFileSync(f, "utf8");
    if (/location\.(assign|replace)\(\s*["'`]\/(welcome|login)|location\.href\s*=\s*["'`]\/(welcome|login)|router\.(push|replace)\(\s*["'`]\/(welcome|login)/.test(src)) offenders.push(f);
  }
  expect(offenders).toEqual([]);
});
