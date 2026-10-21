import Link from "next/link";
import { ArrowLeft } from "lucide-react";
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
        <Link href="/" className="back-link">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          Back to LuxBoom
        </Link>
        <h1>Privacy notice</h1>
        <TermsContent terms={{ version: 1, body: PRIVACY_BODY, updatedAt: null }} meta={`Last updated ${PRIVACY_UPDATED}`} />
      </main>
    </div>
  );
}
