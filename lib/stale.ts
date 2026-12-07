// A page opened before a new version went live calls buttons (server actions) the new version no longer
// has. Only that exact error reloads the page, at most once every 10 minutes, and never when the browser
// can't remember the last reload (so a reload loop is impossible).
const STALE = /Failed to find Server Action|Server Action .* was not found|older or newer deployment/i;

/** `to`: open this address on the new version instead of reloading this one (a stock being switched to). */
export function reloadIfStale(e: unknown, to?: string): boolean {
  const msg = e instanceof Error ? e.message : String(e ?? "");
  if (!STALE.test(msg)) return false;
  try {
    const last = Number(sessionStorage.getItem("lb_stale_reload") ?? 0);
    if (Date.now() - last < 10 * 60_000) return false;
    sessionStorage.setItem("lb_stale_reload", String(Date.now()));
  } catch {
    return false;
  }
  if (to) window.location.assign(to);
  else window.location.reload();
  return true;
}
