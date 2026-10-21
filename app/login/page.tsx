import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { GrowthArt } from "@/components/GrowthArt";
import { Wordmark } from "@/components/Marks";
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
          <p className="login-sub">Green Dot and Purple Diamond setups across NSE and BSE, updated through the day.</p>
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

          <section className="login-indicators" aria-labelledby="indicators-title">
            <h2 id="indicators-title">Better with LuxBro&apos;s indicators</h2>
            <p>
              LuxBoom is built to work with LuxBro&apos;s three TradingView indicators. Find the setup here, then read it on
              your chart with the same signals.
            </p>
            <a href={INDICATORS_URL} target="_blank" rel="noopener noreferrer">
              See the indicators on TradingView
              <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
            </a>
          </section>
        </div>
      </main>

      <div className="login-art">
        <GrowthArt />
      </div>
    </div>
  );
}
