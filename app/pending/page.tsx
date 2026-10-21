import { signOut } from "@/app/actions";
import { CheckAgain } from "./check-again";
import { Wordmark } from "@/components/Marks";
import { SiteFooter } from "@/components/SiteFooter";
import { createClient } from "@/lib/supabase/server";
import { isDemo } from "@/lib/config";
import { todayIST } from "@/lib/dates";
import { displayLogin } from "@/lib/members";

export const dynamic = "force-dynamic";
export const metadata = { title: "Waiting for approval · LuxBoom" };

export default async function PendingPage() {
  let email: string | null = null;
  let removed = false;
  let expired = false;
  if (!isDemo) {
    const supabase = await createClient();
    // From the sign-in token, which still works after an admin ended this member's sessions.
    const { data } = await supabase.auth.getClaims();
    const claims = data?.claims;
    email = displayLogin(claims?.email as string | undefined);
    if (claims?.sub) {
      const { data: profile } = await supabase.from("profiles").select("*").eq("id", claims.sub).maybeSingle();
      removed = profile?.status === "removed";
      expired = !removed && typeof profile?.expires_at === "string" && profile.expires_at < todayIST();
    }
  }

  return (
    <div className="login plain">
      <header className="login-top">
        <span className="wordmark">
          <Wordmark />
        </span>
      </header>
      <main className="login-main">
        <div className="login-card">
          <h1>{removed ? "Access removed" : expired ? "Access ended" : "You're on the list"}</h1>
          <p className="login-sub">
            {expired
              ? "Your LuxBoom access period has ended. Message the LuxBoom team on TradingView to extend it."
              : removed
                ? "Your access to LuxBoom has been removed. Message the LuxBoom team on TradingView if you think this is a mistake."
                : `${email ?? "Your account"} is waiting for approval by the LuxBoom team. You can check again at any time.`}
          </p>
          <form action={signOut} className="pending-actions">
            {!removed && !expired && <CheckAgain />}
            <button type="submit" className="button">
              Sign out
            </button>
          </form>
        </div>
      </main>
      <SiteFooter className="wrap" />
    </div>
  );
}
