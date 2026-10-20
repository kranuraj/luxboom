import { ProfileForm } from "@/components/ProfileForm";
import { Wordmark } from "@/components/Marks";
import { SetPasswordForm } from "@/components/SetPasswordForm";
import { readOwnProfile } from "@/lib/own-profile";
import { completeProfile } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Complete your profile · LuxBoom" };

export default async function WelcomePage() {
  const me = await readOwnProfile();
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
          {me.tempPassword ? (
            <>
              <h1>Welcome to LuxBoom</h1>
              <p>Choose your own password to replace the temporary one you were given.</p>
              <SetPasswordForm username={me.username} />
            </>
          ) : (
            <>
              <h1>Complete your profile</h1>
              <p>Add your TradingView username so LuxBro can give you access.</p>
              <ProfileForm action={completeProfile} name={me.name} tradingview={me.tradingview} email={me.email} submitLabel="Continue" />
            </>
          )}
        </div>
      </main>
    </div>
  );
}
