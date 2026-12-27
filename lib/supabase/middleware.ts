import { createServerClient } from "@supabase/ssr";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAnonKey, supabaseUrl } from "@/lib/config";
import { todayIST } from "@/lib/dates";
import { deviceLabel } from "@/lib/device-label";
import { isTempPassword } from "@/lib/members";
import { DEFAULT_TERMS_VERSION, TERMS_HEADER } from "@/lib/terms-default";
import { REMEMBER_COOKIE, withRemember } from "@/lib/remember";

// /.well-known/assetlinks.json: proves the Android app belongs to this site (Android checks it before showing the app full screen).
const PUBLIC_PATHS = ["/login", "/auth", "/terms", "/privacy", "/help", "/robots.txt", "/manifest.webmanifest", "/sw.js", "/.well-known/assetlinks.json"];
export const ACCESS_COOKIE = "lb_access";
// How long a member's approval state is remembered before it is checked again.
const ACCESS_TTL_MS = 2 * 60 * 1000;

type Access = { u: string; s?: string; approved: boolean; admin: boolean; needsProfile: boolean; /** A newer Terms of use to agree to (a pop-up over the page, not a trip to /welcome). */ needsTerms?: boolean; /** The end date when a member's access has run out (never cached). */ ended?: string; t: number };

// The cached access state is signed so it can't be edited in the browser. Its own secret when set,
// otherwise the server key. Without either (local development) nothing is cached and every visit
// checks the database.
const SECRET = process.env.ACCESS_COOKIE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
let hmacKey: Promise<CryptoKey> | null = null;

async function sign(payload: string) {
  hmacKey ??= crypto.subtle.importKey("raw", new TextEncoder().encode(`lb-access:${SECRET}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", await hmacKey, new TextEncoder().encode(payload));
  return btoa(String.fromCharCode(...new Uint8Array(mac))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Compares two signatures in constant time (how long it takes says nothing about where they differ). */
function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function readAccess(request: NextRequest, userId: string, sessionId?: string): Promise<Access | null> {
  if (!SECRET) return null;
  try {
    const raw = request.cookies.get(ACCESS_COOKIE)?.value;
    if (!raw) return null;
    const [payload, mac] = decodeURIComponent(raw).split(".");
    if (!payload || !mac || !sameText(mac, await sign(payload))) return null;
    const a = JSON.parse(atob(payload)) as Access;
    const age = Date.now() - a.t;
    return a.u === userId && a.s === sessionId && age >= 0 && age < ACCESS_TTL_MS ? a : null;
  } catch {
    return null;
  }
}

async function writeAccess(response: NextResponse, access: Access) {
  if (!SECRET) return;
  const payload = btoa(JSON.stringify(access));
  response.cookies.set(ACCESS_COOKIE, encodeURIComponent(`${payload}.${await sign(payload)}`), {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: "/",
    maxAge: ACCESS_TTL_MS / 1000,
  });
}

// Refreshes the session cookie and routes members by access state:
// signed out → /login, missing details or a temporary password → /welcome, newer Terms → a pop-up over the page,
// waiting for approval or past the expiry date → /pending, admin pages → admins only.
// This is navigation only; the database's security rules decide what each person can actually read or change.
export async function updateSession(request: NextRequest, requestHeaders: Headers) {
  // Only this file says a member must agree to new Terms; a browser can't ask for the pop-up itself.
  requestHeaders.delete(TERMS_HEADER);
  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const remember = request.cookies.get(REMEMBER_COOKIE)?.value !== "0";

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: requestHeaders } });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, withRemember(options, remember)));
      },
    },
  });

  // Verifies the session token locally when possible, instead of a round trip to the auth server.
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  const sessionId = data?.claims?.session_id as string | undefined;
  // Set by the admin when creating a login or resetting a password; cleared when the member picks their own.
  const tempPassword = isTempPassword(data?.claims?.app_metadata);

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  const redirect = (to: string) => {
    const url = request.nextUrl.clone();
    url.pathname = to;
    url.search = "";
    const res = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  if (!userId) {
    return isPublic ? response : redirect("/login");
  }

  // Admin, set-up and waiting pages are always checked against the database, never the remembered state,
  // so an approval or a new expiry date takes effect on the next visit.
  const live = path.startsWith("/admin") || path.startsWith("/welcome") || path.startsWith("/pending");
  let access = live ? null : await readAccess(request, userId, sessionId);
  if (!access) {
    type Profile = {
      status: string;
      is_admin: boolean;
      tradingview_username?: string | null;
      expires_at?: string | null;
      terms_version?: number | null;
      active_session?: string | null;
      active_sessions?: string[] | null;
    };
    // One call for the profile, the latest Terms version and whether this session is alive
    // (supabase/member-access.sql); before that's run, the three separate reads as before.
    let row: unknown = null;
    let error: unknown = null;
    let latest: { version?: number } | null = null;
    let aliveKnown: boolean | null = null;
    const one = await supabase.rpc("member_access");
    if (!one.error) {
      const v = (one.data ?? null) as (Record<string, unknown> & { latest_terms?: number | null; alive?: boolean }) | null;
      if (v) {
        const { latest_terms, alive, ...profileRow } = v;
        row = profileRow;
        latest = { version: latest_terms ?? undefined };
        aliveKnown = alive === true ? true : alive === false ? false : null;
      }
    } else {
      // "*" keeps this to one query whichever optional columns the database has so far.
      const [p, t] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
        // The latest published Terms of use; before the terms table exists, the built-in version.
        supabase.from("terms_documents").select("version").order("version", { ascending: false }).limit(1).maybeSingle(),
      ]);
      row = p.data;
      error = p.error;
      latest = t.data as { version?: number } | null;
    }
    // A newer built-in version is stored on its first use, so it counts as current already.
    const termsVersion = Math.max((latest?.version as number | undefined) ?? 0, DEFAULT_TERMS_VERSION);
    if (error) {
      // Couldn't check (a database hiccup). Let the page load; the database's own rules still decide
      // what this person can read. Admin pages stay closed.
      return path.startsWith("/admin") ? redirect("/") : response;
    }
    const profile = row as Profile | null;
    // Sessions ended by a newer sign-in (only the two newest are kept) go to the login page. "Ended" means
    // Supabase has deleted the session, checked in the database (supabase/login-fix.sql): a fresh sign-in
    // always exists there, so it can never be thrown out. Admins are exempt. If the check can't be made
    // (SQL not run yet, a network blip), the member stays signed in; the database still guards the data.
    let ended = false;
    if (profile && !profile.is_admin) {
      if (aliveKnown !== null) ended = aliveKnown === false;
      else {
        const { data: alive, error: aliveError } = await supabase.rpc("session_alive");
        ended = !aliveError && alive === false;
      }
    }
    if (ended) {
      await supabase.auth.signOut({ scope: "local" });
      const res = redirect("/login");
      res.headers.set("location", new URL("/login?error=elsewhere", request.url).toString());
      res.cookies.delete(ACCESS_COOKIE);
      return res;
    }
    // The 2-device limit, enforced here too, not only by the sign-in page: a member session the sign-in
    // step never registered (a modified browser skipping it) is registered now, or signed out if it would
    // be a third device. Admins are exempt. If the check can't be made, the page loads as before.
    // Only on an ordinary page visit: never on the sign-in page or its own registration call (a server
    // action POST), which registers the device itself. Doing it there too registered one browser as two
    // devices and could sign a member out mid-sign-in ("browser didn't keep the login").
    if (
      request.method === "GET" &&
      !isPublic &&
      !request.headers.has("next-action") &&
      profile && !profile.is_admin && "active_sessions" in profile && sessionId && !(profile.active_sessions ?? []).includes(sessionId)
    ) {
      if (await claimUnregistered(request, response, userId, sessionId)) {
        await supabase.auth.signOut({ scope: "local" });
        const res = redirect("/login");
        res.headers.set("location", new URL("/login?error=devices", request.url).toString());
        res.cookies.delete(ACCESS_COOKIE);
        return res;
      }
    }
    const hasDetailColumns = Boolean(profile && "tradingview_username" in profile);
    access = {
      u: userId,
      s: sessionId,
      approved:
        Boolean(profile?.is_admin) ||
        (profile?.status === "approved" && (!profile.expires_at || profile.expires_at >= todayIST())),
      admin: Boolean(profile?.is_admin),
      // Set-up (/welcome) is needed for a missing username. New Terms are agreed in a pop-up over
      // whatever page the member is on, so an update never looks like being signed out.
      needsProfile: hasDetailColumns && !profile?.tradingview_username,
      needsTerms: Boolean(profile && "terms_version" in profile && (profile.terms_version ?? 0) < termsVersion),
      ended:
        !profile?.is_admin && profile?.status === "approved" && typeof profile.expires_at === "string" && profile.expires_at < todayIST()
          ? profile.expires_at
          : undefined,
      t: Date.now(),
    };
    // Only a settled, approved state is remembered; anything else is checked again next time.
    if (access.approved && !access.needsProfile && !access.needsTerms) await writeAccess(response, access);
  }

  // Access period over: not kept signed in. Signed out here and sent to the sign-in page, which says
  // so in a pop-up (the owner's rule for expired members; waiting or removed members still see /pending).
  if (access.ended) {
    // A background request (the sign-in's own device step, a data read, a prefetch) is only refused:
    // signing out there used up the pop-up, leaving a bare sign-in page. The next page visit does it.
    if (request.method !== "GET" || request.headers.has("next-router-prefetch")) return new NextResponse(null, { status: 401 });
    await supabase.auth.signOut({ scope: "local" });
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?ended=${access.ended}`;
    const res = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    res.cookies.delete(ACCESS_COOKIE);
    return res;
  }

  const { approved, admin } = access;
  // Set-up is only for people who have access: anyone waiting, removed or expired goes to /pending first.
  // The temporary-password flag comes from the session itself, so it's never stale.
  const needsProfile = approved && (access.needsProfile || tempPassword);
  const onWelcome = path.startsWith("/welcome");

  if (path.startsWith("/login")) return redirect(needsProfile ? "/welcome" : approved ? "/" : "/pending");
  if (needsProfile && !onWelcome && !isPublic) return redirect("/welcome");
  if (!needsProfile && onWelcome) return redirect(approved ? "/" : "/pending");
  if (!needsProfile && !approved && !path.startsWith("/pending") && !isPublic) return redirect("/pending");
  if (approved && path.startsWith("/pending")) return redirect("/");
  if (path.startsWith("/admin") && !admin) return redirect("/");

  if (approved && access.needsTerms && !isPublic && !onWelcome) {
    // The page loads as usual, with the Terms pop-up over it (app/layout.tsx). Agreeing reloads the page.
    requestHeaders.set(TERMS_HEADER, "1");
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  }
  return response;
}


const DEVICE_COOKIE = "lb_device";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Registers a session the sign-in page didn't (same database step as app/actions.ts claimSession). True if refused as a third device. */
async function claimUnregistered(request: NextRequest, response: NextResponse, userId: string, sessionId: string) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return false;
  let device = request.cookies.get(DEVICE_COOKIE)?.value ?? "";
  if (!UUID_RE.test(device)) {
    device = crypto.randomUUID();
    response.cookies.set(DEVICE_COOKIE, device, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV !== "development", path: "/", maxAge: 400 * 24 * 3600 });
  }
  const ua = request.headers.get("user-agent") ?? "";
  try {
    const service = createServiceClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await service.rpc("claim_session", { p_user: userId, p_session: sessionId, p_device: device, p_label: deviceLabel(ua) });
    return !error && data === "device_limit";
  } catch {
    return false;
  }
}
