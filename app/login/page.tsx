import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { GrowthArt } from "@/components/GrowthArt";
import { Wordmark } from "@/components/Marks";
import { SiteFooter } from "@/components/SiteFooter";
import { isDemo } from "@/lib/config";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in · LuxBoom" };

const INDICATORS_URL = "https://www.tradingview.com/u/luxbro/#published-scripts";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="login">
      <header className="login-top">
        <span className="wordmark">
          <Wordmark />
        </span>
      </header>

      <main className="login-main">
        <div className="login-card">
          <h1>Sign in to LuxBoom</h1>
          <p className="login-sub">A rule-based screener for Green Dot and GD Breakout setups across NSE and BSE.</p>
          {isDemo ? (
            <>
              <p className="notice">Demo mode: login is off until Supabase is connected.</p>
              <Link className="button primary" href="/" style={{ marginTop: 16 }}>
                Open the screener
              </Link>
            </>
          ) : (
            <>
              <LoginForm linkError={error === "link"} />
              <p className="login-invite">Invite-only. Forgot your password or need a login? Message the LuxBoom team.</p>
            </>
          )}

          <section className="login-indicators" aria-labelledby="indicators-title">
            <h2 id="indicators-title">Best with LuxBoom indicators</h2>
            <p>Built to go with LuxBoom&apos;s TradingView indicators.</p>
            <a href={INDICATORS_URL} target="_blank" rel="noopener noreferrer">
              View on TradingView
              <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
            </a>
            <p className="login-affiliation">Not affiliated with TradingView, Inc.</p>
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
