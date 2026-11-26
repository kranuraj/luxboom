// A page opened before a new version went live calls buttons (server actions) and code files the new
// version no longer has. The fix is simply to load the page again; at most once a minute, so a real
// fault can't cause a reload loop.
const STALE = /Server Action|older or newer deployment|ChunkLoadError|Loading chunk|dynamically imported module/i;

export function isStale(e: unknown): boolean {
  const msg = e instanceof Error ? `${e.name} ${e.message}` : String(e ?? "");
  return STALE.test(msg);
}

/** Reloads onto the new version if this error came from an old page. True if it is reloading. */
export function reloadIfStale(e: unknown): boolean {
  if (!isStale(e)) return false;
  try {
    const last = Number(sessionStorage.getItem("lb_stale_reload") ?? 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem("lb_stale_reload", String(Date.now()));
  } catch {
    // no storage: reload anyway
  }
  window.location.reload();
  return true;
}
