"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isDemo } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp, logEvent } from "@/lib/security";
import { displayLogin, loginEmail } from "@/lib/members";
import { deviceLabel } from "@/lib/device-label";

export async function signOut() {
  if (!isDemo) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  (await cookies()).delete("lb_access");
  redirect("/login");
}

const DEVICE_COOKIE = "lb_device";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;


/**
 * Runs right after a password sign-in. Members may use at most 2 devices, signed in on both at once:
 * this device is registered (or refused as a third), and any session older than the two newest is signed out.
 * Admins are exempt (the database skips them).
 */
export async function claimSession(login = "", lastTry = true): Promise<{ ok: boolean; message?: string; retry?: boolean }> {
  if (isDemo) return { ok: true };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  const sessionId = data?.claims?.session_id as string | undefined;
  if (!userId || !sessionId) {
    // The browser may still be writing the new sign-in; the sign-in form asks once more before giving up.
    if (!lastTry) return { ok: false, retry: true };
    if (login) await reportLoginFailure(login, "session_not_saved");
    return {
      ok: false,
      message: "Your browser didn't keep the sign-in. Allow cookies for this site (or leave private mode), or try Chrome or Safari.",
    };
  }

  const jar = await cookies();
  let device = jar.get(DEVICE_COOKIE)?.value ?? "";
  if (!UUID_RE.test(device)) {
    device = crypto.randomUUID();
    jar.set(DEVICE_COOKIE, device, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV !== "development", path: "/", maxAge: 400 * 24 * 3600 });
  }
  const ua = (await headers()).get("user-agent") ?? "";

  const { data: result, error } = await createAdminClient().rpc("claim_session", {
    p_user: userId,
    p_session: sessionId,
    p_device: device,
    p_label: deviceLabel(ua),
  });
  if (error) {
    // Before supabase/devices.sql is run the function doesn't exist; sign-in carries on as before.
    console.error("claim_session:", error.message);
    return { ok: true };
  }
  const username = displayLogin((data?.claims?.email as string | undefined) ?? "") || null;
  if (result !== "device_limit") await logEvent("login_ok", { userId, username }, await whereFrom());
  if (result === "device_limit") {
    await supabase.auth.signOut({ scope: "local" });
    jar.delete("lb_access");
    await logEvent("device_limit", { userId, username }, `Sign-in refused: third device · ${await whereFrom()}`);
    return {
      ok: false,
      message: "Your account is already used on 2 devices. Message the LuxBoom team on TradingView to switch devices.",
    };
  }
  return { ok: true };
}

const GUARD_KINDS = new Set(["copy", "cut", "right-click", "select-all", "save", "print", "view-source", "drag", "devtools", "screenshot"]);

/**
 * Records a blocked copy, right-click, print or developer-tools attempt in the security log.
 * At most 20 entries per member an hour, so a held key can't flood the log. Admins aren't logged.
 */
/** Forgets the remembered access check, so the next page load sees newly published Terms. */
export async function forgetAccess(): Promise<void> {
  (await cookies()).delete("lb_access");
}

export async function reportGuard(kind: string): Promise<void> {
  if (isDemo || !GUARD_KINDS.has(kind)) return;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub as string | undefined;
    if (!userId) return;
    const admin = createAdminClient();
    const { data: me } = await admin.from("profiles").select("is_admin, username").eq("id", userId).maybeSingle();
    if (!me || me.is_admin) return;
    const since = new Date(Date.now() - 60 * 60_000).toISOString();
    const { count } = await admin
      .from("security_events")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .in("event", ["copy_attempt", "devtools_open", "screenshot_key"])
      .gte("at", since);
    if ((count ?? 0) >= 20) return;
    await logEvent(kind === "devtools" ? "devtools_open" : kind === "screenshot" ? "screenshot_key" : "copy_attempt", { userId, username: (me.username as string | null) ?? null }, kind);
  } catch {
    // Logging is best effort.
  }
}

/** Where the visitor is, from Vercel's own headers (the browser can't set these). */
async function whereFrom() {
  const h = await headers();
  const country = h.get("x-vercel-ip-country") ?? "";
  const city = decodeURIComponent(h.get("x-vercel-ip-city") ?? "");
  const ua = h.get("user-agent") ?? "";
  return [country && `country ${country}${city ? ` (${city})` : ""}`, deviceLabel(ua)].filter(Boolean).join(" · ");
}

/** Why a sign-in failed, in plain words, with what usually fixes it. */
const LOGIN_REASONS: Record<string, string> = {
  invalid_credentials:
    "Wrong username or password. Check the username's spelling, keyboard language (e.g. Arabic), auto-capitals and a trailing space from autofill. Fix: set a new temporary password in Admin.",
  email_not_confirmed: "This login isn't confirmed. Fix: recreate the login in Admin.",
  email_provider_disabled: "Password sign-in is switched off in Supabase (Authentication → Providers → Email). Fix: switch it back on.",
  over_request_rate_limit: "Too many attempts from this network in a few minutes; Supabase paused it. Fix: wait 5–10 minutes, then try once.",
  over_email_send_rate_limit: "Too many email links requested. Fix: wait an hour.",
  user_banned: "This login is blocked in Supabase. Fix: check the member in Supabase → Authentication → Users.",
  network:
    "Their browser couldn't reach the sign-in service (supabase.co). Usually a blocking network, VPN, ad blocker or data-saver browser. Fix: try mobile data, or Chrome / Safari.",
  cookies_blocked: "The browser blocks cookies, so the login can't be kept. Fix: allow cookies for this site, or use normal (not private) mode.",
  session_not_saved:
    "Password was right, but the browser didn't keep the login (cookies blocked or a data-saver browser). Fix: allow cookies, or use Chrome / Safari.",
  old_browser: "The browser is too old for the site. Fix: update the phone's browser, or use Chrome / Safari.",
  unknown: "Sign-in failed for an unclear reason. Ask the member for a screenshot.",
};

/**
 * Records a failed sign-in in the security log (username, Supabase's reason, country, browser),
 * so a member who can't get in can be helped. At most 20 per username an hour.
 */
export async function reportLoginFailure(login: string, reason: string): Promise<void> {
  if (isDemo) return;
  try {
    // Shown the same way as the member's other log entries (@username, or the admin's email).
    const username = (displayLogin(loginEmail(login.slice(0, 80))) ?? "").slice(0, 80);
    if (!username) return;
    const why = reason in LOGIN_REASONS ? reason : "unknown";
    const since = new Date(Date.now() - 60 * 60_000).toISOString();
    const admin = createAdminClient();
    const { count } = await admin
      .from("security_events")
      .select("id", { count: "exact", head: true })
      .eq("event", "login_failed")
      .eq("username", username)
      .gte("at", since);
    if ((count ?? 0) >= 20) return;
    // Anyone can call this before signing in, so also cap it per network (30 an hour) and overall
    // (300 an hour): changing the username can't flood the log.
    const ip = await clientIp();
    const recent = (column?: "ip") => {
      let q = admin.from("security_events").select("id", { count: "exact", head: true }).eq("event", "login_failed").gte("at", since);
      if (column && ip) q = q.eq("ip", ip);
      return q;
    };
    const [{ count: fromIp }, { count: total }] = await Promise.all([recent("ip"), recent()]);
    if ((ip && (fromIp ?? 0) >= 30) || (total ?? 0) >= 300) return;
    const where = await whereFrom();
    // Data-saver browsers break the site even when the password is right.
    const note = /Opera Mini|UC Browser/.test(where) ? " Note: this browser's data-saver mode breaks sign-in; use Chrome or Safari." : "";
    // Reported by the sign-in page, not checked by the server: say so, so it's never taken as proof.
    await logEvent("login_failed", { username }, `(Reported by the sign-in page, unverified.) ${LOGIN_REASONS[why]}${note} [${why} · ${where}]`);
  } catch {
    // Logging is best effort.
  }
}
