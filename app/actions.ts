"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isDemo } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/security";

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

/** A short readable name for the browser, shown to the admin ("Chrome on Android"). */
function deviceLabel(ua: string) {
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "unknown";
  return `${browser} on ${os}`;
}

/**
 * Runs right after a password sign-in. Members may use at most 2 devices, signed in on both at once:
 * this device is registered (or refused as a third), and any session older than the two newest is signed out.
 * Admins are exempt (the database skips them).
 */
export async function claimSession(): Promise<{ ok: boolean; message?: string }> {
  if (isDemo) return { ok: true };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  const sessionId = data?.claims?.session_id as string | undefined;
  if (!userId || !sessionId) return { ok: false, message: "Couldn't sign in right now. Try again." };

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
  if (result === "device_limit") {
    await supabase.auth.signOut({ scope: "local" });
    jar.delete("lb_access");
    await logEvent("device_limit", { userId }, "Sign-in refused: third device");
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
