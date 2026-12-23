import Link from "next/link";
import { BackToScreener } from "@/components/BackToScreener";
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
        <BackToScreener label="Back to LuxBoom" />
        <h1>Terms of use</h1>
        <TermsContent terms={terms} />
      </main>
    </div>
  );
}
