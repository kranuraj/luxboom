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
    const { data } = await supabase.auth.getUser();
    email = displayLogin(data.user?.email);
    if (data.user) {
      const { data: profile } = await supabase.from("profiles").select("*").eq("id", data.user.id).maybeSingle();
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
              ? "Your LuxBoom access period has ended. Message the LuxBoom team to extend it."
              : removed
                ? "Your access to LuxBoom has been removed. Message the LuxBoom team if you think this is a mistake."
                : `The LuxBoom team will approve ${email ?? "your account"} soon. Message the LuxBoom team if you're waiting, then check again.`}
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
