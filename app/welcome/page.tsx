import { ProfileForm } from "@/components/ProfileForm";
import { Wordmark } from "@/components/Marks";
import { SetPasswordForm } from "@/components/SetPasswordForm";
import { SiteFooter } from "@/components/SiteFooter";
import { TermsForm } from "@/components/TermsForm";
import { readOwnProfile } from "@/lib/own-profile";
import { completeProfile } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Welcome · LuxBoom" };

// One set-up step at a time: a new password (with the terms), a TradingView username for older
// accounts, or agreeing to the terms (first visit, or after they change).
export default async function WelcomePage() {
  const me = await readOwnProfile();
  return (
    <div className="login plain">
      <header className="login-top">
        <span className="wordmark">
          <Wordmark />
        </span>
      </header>
      <main className="login-main">
        <div className="login-card">
          {me.tempPassword ? (
            <>
              <h1>Welcome to LuxBoom</h1>
              <p className="login-sub">Choose your own password to replace the temporary one you were given.</p>
              <SetPasswordForm username={me.username} needsTerms={me.needsTerms} />
            </>
          ) : !me.tradingview ? (
            <>
              <h1>Complete your profile</h1>
              <p className="login-sub">Add your TradingView username so LuxBro can give you access.</p>
              <ProfileForm action={completeProfile} name={me.name} tradingview={me.tradingview} email={me.email} submitLabel="Continue" />
            </>
          ) : (
            <>
              <h1>Terms of use</h1>
              <p className="login-sub">Before you continue, please read and agree to the terms for using LuxBoom.</p>
              <TermsForm />
            </>
          )}
        </div>
      </main>
      <SiteFooter className="wrap" />
    </div>
  );
}
