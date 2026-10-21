import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Wordmark } from "@/components/Marks";
import { SiteFooter } from "@/components/SiteFooter";
import { TERMS_VERSION } from "@/lib/terms";

export const metadata = { title: "Terms of use · LuxBoom" };

// Plain-language terms. Keep TERMS_VERSION in lib/terms.ts in step when these change.
export default function TermsPage() {
  return (
    <div className="terms-page">
      <header className="login-top">
        <Link href="/" className="wordmark" aria-label="LuxBoom home">
          <Wordmark />
        </Link>
      </header>
      <main className="wrap terms">
        <Link href="/" className="back-link">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          Back
        </Link>
        <h1>Terms of use</h1>
        <p className="terms-meta">Version {TERMS_VERSION} · Please read before using LuxBoom.</p>

        <section>
          <h2>1. Education only</h2>
          <p>
            LuxBoom is a free tool that lists stocks matching technical conditions from LuxBro&apos;s indicators. It is for learning
            and research. Nothing on LuxBoom, in its share images or in any message about it is a recommendation, tip or
            advice to buy, sell or hold any security.
          </p>
        </section>

        <section>
          <h2>2. Not a SEBI-registered adviser</h2>
          <p>
            LuxBoom and LuxBro are not registered with SEBI as an investment adviser or research analyst. Speak to a
            SEBI-registered adviser before making investment decisions.
          </p>
        </section>

        <section>
          <h2>3. Your decisions, your risk</h2>
          <p>
            Trading and investing carry risk, including the loss of your capital. Past signals do not predict future results.
            You alone are responsible for your trades and their outcome.
          </p>
        </section>

        <section>
          <h2>4. No guarantee of accuracy</h2>
          <p>
            Prices and other data come from third-party sources and may be delayed, incomplete or wrong. Signals during market
            hours are provisional and can change by the close. LuxBoom may be unavailable or change at any time.
          </p>
        </section>

        <section>
          <h2>5. No liability</h2>
          <p>
            To the fullest extent the law allows, LuxBro is not liable for any loss or damage, direct or indirect, arising from
            using or relying on LuxBoom.
          </p>
        </section>

        <section>
          <h2>6. Your access</h2>
          <p>
            Your login is personal. Don&apos;t share it, resell access, or copy LuxBoom&apos;s data in bulk. LuxBro may change,
            pause or end your access at any time, including at the end of any access period.
          </p>
        </section>

        <section>
          <h2>7. Your information</h2>
          <p>
            We keep only what&apos;s needed to run your account: your username (your TradingView username), an optional name,
            and when you signed in and agreed to these terms. Passwords are stored securely by our login provider and are never
            visible to us. We don&apos;t sell your information.
          </p>
        </section>

        <section>
          <h2>8. Changes and law</h2>
          <p>
            These terms may be updated; you&apos;ll be asked to agree again when they change. They are governed by the laws of
            India.
          </p>
        </section>
      </main>
      <SiteFooter className="wrap" />
    </div>
  );
}
