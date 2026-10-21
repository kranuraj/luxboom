import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Wordmark } from "@/components/Marks";
import { TermsContent } from "@/components/TermsContent";

export const metadata = { title: "Terms of use · LuxBoom" };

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
        <TermsContent />
      </main>
    </div>
  );
}
