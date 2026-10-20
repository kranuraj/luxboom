import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAnonKey, supabaseUrl } from "@/lib/config";

const PUBLIC_PATHS = ["/login", "/auth"];

// Refreshes the session cookie and routes members by access state:
// signed out → /login, waiting for approval → /pending, admin pages → admins only.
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

  const {
    data: { user },
  } = await supabase.auth.getUser();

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

  if (!user) {
    return isPublic ? response : redirect("/login");
  }

  type Profile = { status: string; is_admin: boolean; full_name?: string | null; tradingview_username?: string | null };
  let profile: Profile | null = null;
  let hasDetailColumns = true;
  const full = await supabase
    .from("profiles")
    .select("status, is_admin, full_name, tradingview_username")
    .eq("id", user.id)
    .maybeSingle();
  if (full.error) {
    // The name and TradingView columns haven't been added to the database yet: skip that step.
    hasDetailColumns = false;
    const basic = await supabase.from("profiles").select("status, is_admin").eq("id", user.id).maybeSingle();
    profile = basic.data as Profile | null;
  } else {
    profile = full.data as Profile | null;
  }

  const approved = profile?.status === "approved" || Boolean(profile?.is_admin);
  // New members first give their name and TradingView username.
  const needsProfile = hasDetailColumns && (!profile?.full_name || !profile?.tradingview_username);
  const onWelcome = path.startsWith("/welcome");

  if (path.startsWith("/login")) return redirect(needsProfile ? "/welcome" : approved ? "/" : "/pending");
  if (needsProfile && !onWelcome && !isPublic) return redirect("/welcome");
  if (!needsProfile && onWelcome) return redirect(approved ? "/" : "/pending");
  if (!needsProfile && !approved && !path.startsWith("/pending") && !isPublic) return redirect("/pending");
  if (approved && path.startsWith("/pending")) return redirect("/");
  if (path.startsWith("/admin") && !profile?.is_admin) return redirect("/");

  return response;
}
