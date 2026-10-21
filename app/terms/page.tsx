import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Wordmark } from "@/components/Marks";
import { TermsContent } from "@/components/TermsContent";
import { getCurrentTerms } from "@/lib/terms-store";

export const metadata = { title: "Terms of use · LuxBoom" };

export default async function TermsPage() {
  const terms = await getCurrentTerms();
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
        <h1>Terms of use</h1>
        <TermsContent terms={terms} />
      </main>
    </div>
  );
}
