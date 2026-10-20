import Link from "next/link";
import { Wordmark } from "@/components/Marks";
import { isDemo } from "@/lib/config";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in · LuxBoom" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="auth">
      <header className="auth-board">
        <div className="wrap">
          <span className="wordmark">
            <Wordmark light />
          </span>
        </div>
      </header>
      <main className="auth-main">
        <div className="auth-card">
          <h1>Sign in to LuxBoom</h1>
          <p>Access is invite-only for members of the LuxBro traders group. New sign-ins wait for approval.</p>
          {isDemo ? (
            <>
              <p className="notice">Demo mode: login is off until Supabase is connected.</p>
              <Link className="button primary" href="/" style={{ marginTop: 16 }}>
                Open the screener
              </Link>
            </>
          ) : (
            <LoginForm linkError={error === "link"} />
          )}
        </div>
      </main>
    </div>
  );
}
