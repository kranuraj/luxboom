import { Wordmark } from "@/components/Marks";
import { isDemo } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import { WelcomeForm } from "./welcome-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Complete your profile · LuxBoom" };

export default async function WelcomePage() {
  let name = "";
  let tradingview = "";
  let email: string | null = null;

  if (!isDemo) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    email = user?.email ?? null;
    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, tradingview_username")
        .eq("id", user.id)
        .maybeSingle();
      // Google sign-ins come with a name; pre-fill it so the member only has to check it.
      const meta = user.user_metadata ?? {};
      name = profile?.full_name ?? meta.full_name ?? meta.name ?? "";
      tradingview = profile?.tradingview_username ?? "";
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
          <h1>Complete your profile</h1>
          <p>Tell us who you are so LuxBro can approve your access.</p>
          <WelcomeForm name={name} tradingview={tradingview} email={email} />
        </div>
      </main>
    </div>
  );
}
