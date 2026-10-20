import { signOut } from "@/app/actions";
import { Wordmark } from "@/components/Marks";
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
    email = displayLogin(data.user?.email, data.user?.user_metadata);
    if (data.user) {
      const { data: profile } = await supabase.from("profiles").select("*").eq("id", data.user.id).maybeSingle();
      removed = profile?.status === "removed";
      expired = !removed && typeof profile?.expires_at === "string" && profile.expires_at < todayIST();
    }
  }

  return (
    <div className="auth">
      <header className="auth-board">
        <div className="wrap">
          <span className="wordmark">
            <Wordmark />
          </span>
        </div>
      </header>
      <main className="auth-main">
        <div className="auth-card">
          <h1>{removed ? "Access removed" : expired ? "Access ended" : "You're on the list"}</h1>
          <p>
            {expired
              ? "Your LuxBoom access period has ended. Message LuxBro in the group to extend it."
              : removed
                ? "Your access to LuxBoom has been removed. Message LuxBro in the group if you think this is a mistake."
                : `LuxBro will approve ${email ?? "your account"} soon. Refresh this page after you get the go-ahead in the group.`}
          </p>
          <form action={signOut}>
            <button type="submit" className="button">
              Sign out
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
