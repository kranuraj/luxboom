import Link from "next/link";
import { ProfileForm } from "@/components/ProfileForm";
import { Wordmark } from "@/components/Marks";
import { SetPasswordForm } from "@/components/SetPasswordForm";
import { SiteFooter } from "@/components/SiteFooter";
import { TermsGate } from "@/components/TermsGate";
import { readOwnProfile } from "@/lib/own-profile";
import { getCurrentTerms } from "@/lib/terms-store";
import { completeProfile } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Welcome · LuxBoom" };

// One set-up step at a time: a new password (with the terms), a TradingView username for older
// accounts, or agreeing to the terms (first visit, or after they change).
export default async function WelcomePage() {
  const [me, terms] = await Promise.all([readOwnProfile(), getCurrentTerms()]);
  const needsTerms = me.termsVersion !== null && me.termsVersion < terms.version;
  return (
    <div className="login plain">
      <header className="login-top">
        <span className="wordmark">
          <Wordmark />
        </span>
      </header>
      <main className="login-main">
        <div className="login-card">
          {needsTerms ? (
            // The terms come first; the pop-up covers this card until they're agreed.
            <>
              <h1>Welcome to LuxBoom</h1>
              <p className="login-sub">Please read and agree to the Terms of use to continue.</p>
              <TermsGate terms={terms} updated={(me.termsVersion ?? 0) > 0} />
            </>
          ) : me.tempPassword ? (
            <>
              <h1>Welcome to LuxBoom</h1>
              <p className="login-sub">Choose your own password to replace the temporary one you were given.</p>
              <SetPasswordForm username={me.username} />
            </>
          ) : !me.tradingview ? (
            <>
              <h1>Complete your profile</h1>
              <p className="login-sub">Add your TradingView username so LuxBoom can give you access.</p>
              <ProfileForm action={completeProfile} name={me.name} tradingview={me.tradingview} email={me.email} submitLabel="Continue" />
            </>
          ) : (
            <>
              <h1>All set</h1>
              <p className="login-sub">You&apos;re ready to use LuxBoom.</p>
              <Link href="/" className="button primary">
                Open the screener
              </Link>
            </>
          )}
        </div>
      </main>
      <SiteFooter className="wrap" />
    </div>
  );
}
