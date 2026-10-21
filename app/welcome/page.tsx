import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { ProfileForm } from "@/components/ProfileForm";
import { Wordmark } from "@/components/Marks";
import { SetPasswordForm } from "@/components/SetPasswordForm";
import { SiteFooter } from "@/components/SiteFooter";
import { TermsGate } from "@/components/TermsGate";
import { readOwnProfile } from "@/lib/own-profile";
import { DEFAULT_TERMS_VERSION } from "@/lib/terms-default";
import { getCurrentTerms } from "@/lib/terms-store";
import { completeProfile } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Welcome · LuxBoom" };

// One set-up step at a time: a new password (with the terms), a username for older
// accounts, or agreeing to the terms (first visit, or after they change).
export default async function WelcomePage() {
  const [me, terms] = await Promise.all([readOwnProfile(), getCurrentTerms()]);
  // The same version the middleware asks for: the built-in one may not be stored yet.
  const required = Math.max(terms.version, DEFAULT_TERMS_VERSION);
  const needsTerms = me.termsVersion !== null && me.termsVersion < required;
  // The latest terms couldn't be saved or read: say so rather than show an older version.
  const termsMissing = needsTerms && terms.version < required;
  // Nothing left to set up: straight to the screener, no extra "all set" step.
  if (!needsTerms && !me.tempPassword && me.tradingview) redirect("/");
  return (
    <div className="login plain">
      <header className="login-top">
        <span className="wordmark">
          <Wordmark />
        </span>
      </header>
      <main className="login-main">
        <div className="login-card">
          {termsMissing ? (
            <>
              <h1>Welcome to LuxBoom</h1>
              <p className="login-sub">The Terms of use couldn&apos;t be loaded just now. Please reload this page in a moment.</p>
            </>
          ) : needsTerms ? (
            // The terms come first; the pop-up covers this card until they're agreed.
            <>
              <h1>{(me.termsVersion ?? 0) > 0 ? "Welcome back" : "Welcome to LuxBoom"}</h1>
              <p className="login-sub">Please read and agree to the Terms of use to continue.</p>
              <TermsGate terms={terms} updated={(me.termsVersion ?? 0) > 0} />
            </>
          ) : me.tempPassword ? (
            <>
              <h1>Welcome to LuxBoom</h1>
              <p className="login-sub">Choose your own password to replace the temporary one you were given.</p>
              <SetPasswordForm username={me.username} />
            </>
          ) : (
            <>
              <h1>Complete your profile</h1>
              <p className="login-sub">Add a username to finish setting up.</p>
              <ProfileForm action={completeProfile} name={me.name} tradingview={me.tradingview} email={me.email} submitLabel="Continue" />
            </>
          )}
        </div>
        <form action={signOut} className="welcome-signout">
          <button type="submit" className="text-link">
            Sign out
          </button>
        </form>
      </main>
      <SiteFooter className="wrap" />
    </div>
  );
}
