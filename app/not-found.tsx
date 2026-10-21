import Link from "next/link";
import { Wordmark } from "@/components/Marks";

export const metadata = { title: "Page not found · LuxBoom" };

export default function NotFound() {
  return (
    <div className="login plain">
      <header className="login-top">
        <Link href="/" className="wordmark" aria-label="LuxBoom home">
          <Wordmark />
        </Link>
      </header>
      <main className="login-main">
        <div className="login-card">
          <h1>Page not found</h1>
          <p className="login-sub">This link doesn&apos;t go anywhere. It may be old or mistyped.</p>
          <Link className="button primary" href="/">
            Go to the screener
          </Link>
        </div>
      </main>
    </div>
  );
}
