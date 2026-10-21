import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { DiamondMark, Wordmark } from "@/components/Marks";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata = { title: "Help · LuxBoom" };

const COLUMNS: [string, string][] = [
  ["Stock", "The NSE or BSE symbol and company name. Tap a row to open its chart on TradingView."],
  ["Green dot", "The day the green dot printed. On the GD Breakout tab, the day of the dot the breakout came from."],
  ["Breakout", "The day price broke out after the green dot. A breakout today shows Today in purple."],
  ["LTP", "The last traded price at the latest update, in ₹. It is not live: prices come from scheduled scans."],
  [
    "EMA order",
    "The 10, 20, 50 and 200-day moving averages, highest first. 10 › 20 › 50 › 200 is a fully stacked uptrend; the fully reversed order 200 › 50 › 20 › 10 is shown in light red.",
  ],
  ["Volume", "Volume on the signal day as a multiple of the 21-day average volume. 2× means twice the usual volume."],
  ["Delta", "GD Breakout only. The move from the green dot day's close to the latest close. It is for study, not a track record."],
  ["ADR %", "Average daily range over the last 14 completed days: how much the stock typically moves in a day."],
  ["RSI", "The 14-day Relative Strength Index on the latest day."],
  ["52W High", "How far the latest close is below the 52-week high. At high means within 0.05% of it."],
];

const CHANNEL: [string, string][] = [
  ["3", "Closed between the middle line and 1 deviation below it."],
  ["4", "Closed in the bottom zone, between 1 and 2 deviations below the middle line."],
  ["<4", "Closed more than 2 deviations below the middle line."],
  ["All", "No channel filter."],
];

export default function HelpPage() {
  return (
    <div className="terms-page">
      <header className="login-top">
        <Link href="/" className="wordmark" aria-label="LuxBoom home">
          <Wordmark />
        </Link>
      </header>
      <main className="wrap terms help">
        <Link href="/" className="back-link">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          Back to LuxBoom
        </Link>
        <h1>How to read LuxBoom</h1>
        <p className="terms-meta">A quick guide to the signals, columns and filters.</p>

        <div className="terms-sections">
          <h2 id="signals">The two signals</h2>
          <p>
            <span className="mark-dot dark" aria-hidden="true" /> <strong>Green Dot.</strong> LuxBoom&apos;s momentum signal printed on the
            daily chart. A dark dot forms while momentum is still below zero, earlier in a turn; a light dot forms once momentum is
            already positive.
          </p>
          <p>
            <DiamondMark size={11} /> <strong>GD Breakout.</strong> A later up day that closed above the high of the green dot day. Each
            green dot can break out once.
          </p>

          <h2 id="columns">The columns</h2>
          <dl className="help-list">
            {COLUMNS.map(([term, text]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          <p>
            <strong className="metric-hot">Green bold numbers</strong> mark high readings: volume 2× or more, ADR above 4%, and RSI 55
            or higher.
          </p>

          <h2 id="filters">The filters</h2>
          <p>
            <strong>Stacked EMAs</strong> keeps only stocks whose EMAs are in the 10 › 20 › 50 › 200 order. <strong>IPOs</strong> keeps
            stocks listed in the last 6 months; they also carry an IPO tag. The day chips limit the list to the full history window (90 days unless changed),
            this week or the latest trading day.
          </p>
          <p>
            <strong>Channel</strong> filters by where the signal day closed in a 128-day linear regression channel, measured in standard
            deviations from its middle line:
          </p>
          <dl className="help-list">
            {CHANNEL.map(([term, text]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>

          <h2 id="updates">When the data updates</h2>
          <p>
            LuxBoom scans on trading days. During market hours the results are provisional: a signal can change or disappear by the
            close. The after-close update, by about 16:45 IST, confirms the day. The clock at the top shows the time to the next
            update; scans can run a little late.
          </p>

          <h2 id="note">Please note</h2>
          <p>
            LuxBoom lists stocks only because they met mechanical technical conditions. It is an educational tool, not investment advice
            or a recommendation, and LuxBoom is not registered with SEBI. Always check prices with your broker, and read the{" "}
            <Link href="/terms">Terms of use</Link>.
          </p>
        </div>
        <SiteFooter />
      </main>
    </div>
  );
}
