"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Wordmark } from "@/components/Marks";

export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="login plain">
      <header className="login-top">
        <Link href="/" className="wordmark" aria-label="LuxBoom home">
          <Wordmark />
        </Link>
      </header>
      <main className="login-main">
        <div className="login-card">
          <h1>Something went wrong</h1>
          <p className="login-sub">LuxBoom couldn&apos;t load this page. Try again, and if it keeps happening, contact the admin.</p>
          <div className="pending-actions">
            {/* A full reload: "reset" only redraws in the browser, so a page whose server part failed (or one
                left open across a deploy) would fail again straight away. */}
            <button type="button" className="button primary" onClick={() => window.location.reload()}>
              Try again
            </button>
            <Link className="button" href="/">
              Go to the screener
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
