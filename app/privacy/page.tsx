import Link from "next/link";
import { BackToScreener } from "@/components/BackToScreener";
import { Wordmark } from "@/components/Marks";
import { TermsContent } from "@/components/TermsContent";
import { PRIVACY_BODY, PRIVACY_UPDATED } from "@/lib/privacy";

export const metadata = { title: "Privacy notice · LuxBoom" };

export default function PrivacyPage() {
  return (
    <div className="terms-page">
      <header className="login-top">
        <Link href="/" className="wordmark" aria-label="LuxBoom home">
          <Wordmark />
        </Link>
      </header>
      <main className="wrap terms">
        <BackToScreener label="Back to LuxBoom" />
        <h1>Privacy notice</h1>
        <TermsContent terms={{ version: 1, body: PRIVACY_BODY, updatedAt: null }} meta={`Last updated ${PRIVACY_UPDATED}`} />
      </main>
    </div>
  );
}
