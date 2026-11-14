import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAnonKey, supabaseUrl } from "@/lib/config";
import { todayIST } from "@/lib/dates";
import { isTempPassword } from "@/lib/members";
import { DEFAULT_TERMS_VERSION } from "@/lib/terms-default";
import { REMEMBER_COOKIE, withRemember } from "@/lib/remember";

const PUBLIC_PATHS = ["/login", "/auth", "/terms", "/privacy", "/help", "/robots.txt", "/manifest.webmanifest", "/sw.js"];
export const ACCESS_COOKIE = "lb_access";
// How long a member's approval state is remembered before it is checked again.
const ACCESS_TTL_MS = 10 * 60 * 1000;

type Access = { u: string; s?: string; approved: boolean; admin: boolean; needsProfile: boolean; t: number };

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

async function readAccess(request: NextRequest, userId: string, sessionId?: string): Promise<Access | null> {
  if (!SECRET) return null;
  try {
    const raw = request.cookies.get(ACCESS_COOKIE)?.value;
    if (!raw) return null;
    const [payload, mac] = decodeURIComponent(raw).split(".");
    if (!payload || !mac || mac !== (await sign(payload))) return null;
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
// signed out → /login, missing details, terms not agreed or a temporary password → /welcome,
// waiting for approval or past the expiry date → /pending, admin pages → admins only.
// This is navigation only; the database's security rules decide what each person can actually read or change.
export async function updateSession(request: NextRequest, requestHeaders: Headers) {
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
    // "*" keeps this to one query whichever optional columns the database has so far.
    const [{ data: row, error }, { data: latest }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      // The latest published Terms of use; before the terms table exists, the built-in version.
      supabase.from("terms_documents").select("version").order("version", { ascending: false }).limit(1).maybeSingle(),
    ]);
    // A newer built-in version is stored on its first use, so it counts as current already.
    const termsVersion = Math.max((latest?.version as number | undefined) ?? 0, DEFAULT_TERMS_VERSION);
    if (error) {
      // Couldn't check (a database hiccup). Let the page load; the database's own rules still decide
      // what this person can read. Admin pages stay closed.
      return path.startsWith("/admin") ? redirect("/") : response;
    }
    const profile = row as Profile | null;
    // One active session per member: signing in elsewhere ends this one. Admins are exempt.
    // Up to two sessions per member (supabase/two-sessions.sql); before that SQL, the single saved one.
    const allowed = profile?.active_sessions?.length ? profile.active_sessions : profile?.active_session ? [profile.active_session] : [];
    // A session that isn't on the list is only ended when it's genuinely old. Never while it's being
    // registered (the sign-in's own server action, which adds it to the list), and never in the first
    // two minutes after the password was entered: otherwise a fresh sign-in is thrown out before it can
    // register. The database still refuses data to any session not on the list.
    const isServerAction = request.method === "POST" && request.headers.has("next-action");
    const amr = (data?.claims?.amr as { timestamp?: number }[] | undefined) ?? [];
    const signedInAt = Math.max(0, ...amr.map((m) => (typeof m?.timestamp === "number" ? m.timestamp : 0))) * 1000;
    const justSignedIn = signedInAt > 0 && Date.now() - signedInAt < 2 * 60 * 1000;
    if (profile && !profile.is_admin && allowed.length > 0 && !allowed.includes(sessionId ?? "") && !isServerAction && !justSignedIn) {
      await supabase.auth.signOut({ scope: "local" });
      const res = redirect("/login");
      res.headers.set("location", new URL("/login?error=elsewhere", request.url).toString());
      res.cookies.delete(ACCESS_COOKIE);
      return res;
    }
    const hasDetailColumns = Boolean(profile && "tradingview_username" in profile);
    access = {
      u: userId,
      s: sessionId,
      approved:
        Boolean(profile?.is_admin) ||
        (profile?.status === "approved" && (!profile.expires_at || profile.expires_at >= todayIST())),
      admin: Boolean(profile?.is_admin),
      // Set-up is needed for a missing username or terms not yet agreed (once the column exists).
      needsProfile:
        (hasDetailColumns && !profile?.tradingview_username) ||
        Boolean(profile && "terms_version" in profile && (profile.terms_version ?? 0) < termsVersion),
      t: Date.now(),
    };
    // Only a settled, approved state is remembered; anything else is checked again next time.
    if (access.approved && !access.needsProfile) await writeAccess(response, access);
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

  return response;
}
