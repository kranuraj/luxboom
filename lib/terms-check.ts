import { forgetAccess } from "@/app/actions";

// New Terms are agreed in a pop-up over the page (app/layout.tsx), never by sending the member elsewhere:
// a redirect here bounced between pages once the set-up page stopped showing Terms. If the page loaded
// without the pop-up (the access check was remembered from before the Terms changed), forget that check
// and load the page once more. At most once in 10 minutes, and never without storage: no loops.
export function termsOutdated(): void {
  if (document.querySelector(".terms-gate")) return;
  try {
    const last = Number(sessionStorage.getItem("lb_terms_reload") ?? 0);
    if (Date.now() - last < 10 * 60_000) return;
    sessionStorage.setItem("lb_terms_reload", String(Date.now()));
  } catch {
    return;
  }
  void forgetAccess()
    .catch(() => undefined)
    .then(() => window.location.reload());
}
