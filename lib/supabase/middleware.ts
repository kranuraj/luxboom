import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAnonKey, supabaseUrl } from "@/lib/config";
import { todayIST } from "@/lib/dates";

const PUBLIC_PATHS = ["/login", "/auth"];
export const ACCESS_COOKIE = "lb_access";
// How long a member's approval state is remembered before it is checked again.
const ACCESS_TTL_MS = 10 * 60 * 1000;

type Access = { u: string; approved: boolean; admin: boolean; needsProfile: boolean; t: number };

function readAccess(request: NextRequest, userId: string): Access | null {
  try {
    const raw = request.cookies.get(ACCESS_COOKIE)?.value;
    if (!raw) return null;
    const a = JSON.parse(decodeURIComponent(raw)) as Access;
    return a.u === userId && Date.now() - a.t < ACCESS_TTL_MS ? a : null;
  } catch {
    return null;
  }
}

// Refreshes the session cookie and routes members by access state:
// signed out → /login, missing details or a temporary password → /welcome,
// waiting for approval or past the expiry date → /pending, admin pages → admins only.
// This is navigation only; the database's security rules decide what each person can actually read or change.
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Verifies the session token locally when possible, instead of a round trip to the auth server.
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  // Set by the admin when creating a login or resetting a password; cleared when the member picks their own.
  const tempPassword = (data?.claims?.user_metadata as { temp_password?: boolean } | undefined)?.temp_password === true;

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path.startsWith(p));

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

  // Admin pages are always checked against the database, never the remembered state.
  let access = path.startsWith("/admin") ? null : readAccess(request, userId);
  if (!access) {
    type Profile = { status: string; is_admin: boolean; full_name?: string | null; tradingview_username?: string | null; expires_at?: string | null };
    let profile: Profile | null;
    let hasDetailColumns = true;
    let full = await supabase
      .from("profiles")
      .select("status, is_admin, full_name, tradingview_username, expires_at")
      .eq("id", userId)
      .maybeSingle();
    // Before the usernames SQL adds the expiry column.
    if (full.error) full = await supabase.from("profiles").select("status, is_admin, full_name, tradingview_username").eq("id", userId).maybeSingle();
    if (full.error) {
      // The name and TradingView columns haven't been added to the database yet: skip that step.
      hasDetailColumns = false;
      profile = (await supabase.from("profiles").select("status, is_admin").eq("id", userId).maybeSingle()).data as Profile | null;
    } else {
      profile = full.data as Profile | null;
    }
    access = {
      u: userId,
      approved:
        Boolean(profile?.is_admin) ||
        (profile?.status === "approved" && (!profile.expires_at || profile.expires_at >= todayIST())),
      admin: Boolean(profile?.is_admin),
      needsProfile: hasDetailColumns && (!profile?.full_name || !profile?.tradingview_username),
      t: Date.now(),
    };
    response.cookies.set(ACCESS_COOKIE, encodeURIComponent(JSON.stringify(access)), {
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
      maxAge: ACCESS_TTL_MS / 1000,
    });
  }

  const { approved, admin } = access;
  // The temporary-password flag comes from the session itself, so it's never stale.
  const needsProfile = access.needsProfile || tempPassword;
  const onWelcome = path.startsWith("/welcome");

  if (path.startsWith("/login")) return redirect(needsProfile ? "/welcome" : approved ? "/" : "/pending");
  if (needsProfile && !onWelcome && !isPublic) return redirect("/welcome");
  if (!needsProfile && onWelcome) return redirect(approved ? "/" : "/pending");
  if (!needsProfile && !approved && !path.startsWith("/pending") && !isPublic) return redirect("/pending");
  if (approved && path.startsWith("/pending")) return redirect("/");
  if (path.startsWith("/admin") && !admin) return redirect("/");

  return response;
}
