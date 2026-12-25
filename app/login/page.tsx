import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { LoginAside } from "@/components/LoginAside";
import { Opening } from "@/components/Opening";
import { Wordmark } from "@/components/Marks";
import { SiteFooter } from "@/components/SiteFooter";
import { isDemo } from "@/lib/config";
import { LoginForm } from "./login-form";
import { EndedNotice } from "./ended-notice";
import "./login.css";

export const metadata = { title: "Sign in · LuxBoom" };

const INDICATORS_URL = "https://www.tradingview.com/u/luxbro/#published-scripts";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; password?: string; ended?: string }> }) {
  const query = await searchParams;
  const { error, password, ended } = query;
  // The opening film: once per device, and never over something the member has come here to read or do.
  const opening = !Object.keys(query).length && !(await cookies()).has("lb_opening");
  const endedOn = typeof ended === "string" && /^\d{4}-\d{2}-\d{2}$/.test(ended) ? ended : null;
  return (
    <>
    {opening && <Opening />}
    <div className="lx">
      {endedOn && !isDemo && <EndedNotice date={endedOn} />}
      <main className="lx-main" id="sign-in" tabIndex={-1}>
        {/* Phones: the splash's glowing logo in place of the name. */}
        <span className="lx-logo" aria-hidden="true">
          <span className="splash-glow">
            <i />
            <i />
            <i />
            <i />
          </span>
          <svg viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="50" fill="#0e1116" />
            <path d="M50 22.5 77.5 50 50 77.5 22.5 50Z" fill="#fff" />
          </svg>
        </span>
        <span className="wordmark">
          <Wordmark />
        </span>
        <h1>Sign in to LuxBoom</h1>
        <p className="lx-sub">Welcome back. <span>Enter your details to continue.</span></p>
        {isDemo ? (
          <>
            <p className="notice">Demo mode: login is off until Supabase is connected.</p>
            <Link className="button primary" href="/">
              Open the screener
            </Link>
          </>
        ) : (
          <>
            {password === "saved" && (
              <p className="notice" role="status">
                Password saved. Sign in with your new password.
              </p>
            )}
            {error === "elsewhere" && (
              <p className="notice" role="status">
                You were signed out because your account was signed in on other devices (up to 3 can be signed in at once). Sign in below to continue here.
              </p>
            )}
            {error === "devices" && (
              <p className="notice" role="status">
                Please sign in again to continue on this device.
              </p>
            )}
            <LoginForm linkError={error === "link"} />
          </>
        )}

        <section className="lx-tv" aria-labelledby="indicators-title">
          <h2 id="indicators-title">Best with LuxBoom indicators</h2>
          <a href={INDICATORS_URL} target="_blank" rel="noopener noreferrer">
            View on TradingView
            <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
          </a>
        </section>
      </main>

      <LoginAside />
      <SiteFooter className="lx-foot" />
    </div>
    </>
  );
}
