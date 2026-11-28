import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { GrowthArt } from "@/components/GrowthArt";
import { Wordmark } from "@/components/Marks";
import { SiteFooter } from "@/components/SiteFooter";
import { isDemo } from "@/lib/config";
import { LoginForm } from "./login-form";
import { EndedNotice } from "./ended-notice";

export const metadata = { title: "Sign in · LuxBoom" };

const INDICATORS_URL = "https://www.tradingview.com/u/luxbro/#published-scripts";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; password?: string; ended?: string }> }) {
  const { error, password, ended } = await searchParams;
  const endedOn = typeof ended === "string" && /^\d{4}-\d{2}-\d{2}$/.test(ended) ? ended : null;
  return (
    <div className="login">
      {endedOn && !isDemo && <EndedNotice date={endedOn} />}
      <header className="login-top">
        <span className="wordmark">
          <Wordmark />
        </span>
      </header>

      <main className="login-main">
        <div className="login-card">
          <h1>Sign in to LuxBoom</h1>
          <p className="login-sub">A rule-based screener for GD and GD Breakout setups across NSE and BSE.</p>
          {isDemo ? (
            <>
              <p className="notice">Demo mode: login is off until Supabase is connected.</p>
              <Link className="button primary" href="/" style={{ marginTop: 16 }}>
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

          <section className="login-indicators" aria-labelledby="indicators-title">
            <h2 id="indicators-title">Best with LuxBoom indicators</h2>
            <a href={INDICATORS_URL} target="_blank" rel="noopener noreferrer">
              View on TradingView
              <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
            </a>
          </section>
        </div>
        <SiteFooter className="login-footer" />
      </main>

      <div className="login-art">
        <GrowthArt />
      </div>
    </div>
  );
}
