import Link from "next/link";
import { BackToScreener } from "@/components/BackToScreener";
import { DiamondMark, RetestMark, Wordmark } from "@/components/Marks";
import { PagePhoneNav } from "@/components/PagePhoneNav";
import { SiteFooter } from "@/components/SiteFooter";
import { isDemo } from "@/lib/config";

export const metadata = { title: "Help · LuxBoom" };

const COLUMNS: [string, string][] = [
  ["Stock", "The NSE or BSE symbol and company name. Tap a row to open its chart on TradingView."],
  ["GD", "The day the GD printed. In the Breakout list, the day of the dot the breakout came from."],
  ["Breakout", "The day price broke out after the GD. A breakout today shows Today in purple."],
  ["LTP", "The last traded price at the latest update, in ₹. It is not live: prices come from scheduled scans."],
  [
    "EMA order",
    "The 10, 20, 50 and 200-day moving averages, highest first. 10 › 20 › 50 › 200 is a fully stacked uptrend; the fully reversed order 200 › 50 › 20 › 10 is shown in light red.",
  ],
  ["Volume", "Volume on the signal day as a multiple of the 21-day average volume. 2× means twice the usual volume."],
  ["Delta", "GD Breakout only. The move from the GD day's close to the latest close. It is for study, not a track record."],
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

const RS: [string, string][] = [
  ["RS line", "The stock's price divided by the benchmark (Nifty 500 unless the admin picks another index), multiplied by the stock's close as a share of its 52-week high close. It rises when the stock beats the market and sits near its highs."],
  ["RS line new high", "The RS line closed above its highest level of the previous 52 weeks."],
  ["RS new high before price", "The RS line made a new 52-week high while the price itself did not. Strength against the market often shows before the price breaks out."],
  ["Trend Score", "−100 to +100. A blend of RSI (25%), EMA trend (35%: the 10/21 and 5/20 daily EMAs and the 3/10 weekly EMAs), position within the Bollinger Bands (20%) and the day's move against the benchmark (20%), smoothed with a 5-day EMA. Above 10 is bullish, above 30 strongly so."],
  ["Momentum Score", "(RSI 14 − 50) × 2, so −100 to +100. Above 0 means RSI is above 50."],
  ["RS Rating", "1 to 99: the stock's move against the benchmark, ranked against every stock scanned. 90 means it did better than about 90% of them. RS is the main rating (3, 6, 9 and 12 months, the latest quarter counted twice); 1M, 3M, 6M and 9M each cover just that period, so a high 1M beside a low 9M is a stock turning up."],
  ["RS days", "The share of the last 21 sessions on which the stock did better than the benchmark. Above 60% while the market falls often points to the next leaders."],
  ["Bullish background", "The Trend Score is above 20 (the indicator's green background). Started means it crossed above 20 that session."],
  ["Trend turned up", "The Trend Score crossed above 0 that session."],
  ["Strong bullish", "The Trend Score crossed above 60 that session."],
  ["Filters", "Trend Score and Momentum Score take a threshold (for example 20 and above) or a range (for example 10 to 20). The ticked conditions must all be true on the same session. Results cover every NSE stock (BSE when switched on) for the last 10 sessions, newest first."],
];

const THEMES: [string, string][] = [
  ["Return", "The average move of the theme's stocks over the chosen period (Today, 3 days, 1 week, 1 month or 3 months), each stock counted equally. Under Columns you can add a bar that shows it against the other themes."],
  ["vs Nifty", "The theme's return minus Nifty 50's over the same period. Positive means the theme did better than the market."],
  ["Strength", "From 0 to 100, compared with the other themes. It combines 1-month and 1-week strength against Nifty 50, the share of stocks above their 50-day EMA, stacked EMAs (10 › 20 › 50 › 200), LuxBoom signals in the last 10 sessions and new 52-week highs. The small number beside it is the change over the last week."],
  ["Rank", "The theme's place by strength, with the change since a week ago: ▲ moved up the table, ▼ moved down."],
  ["Breadth", "The share of the theme's stocks trading above their 50-day EMA. A move that many stocks join tends to be broader than one carried by a few."],
  ["Signals", "How many of the theme's stocks printed a GD (●) or a GD Breakout (◆) in the last 10 sessions."],
  ["States", "Leading: ahead of Nifty 50 over the last month and still gaining strength this week. Fading: ahead over the month but losing strength this week. Emerging: behind over the month but gaining strength this week, often the earliest sign of a turn. Lagging: behind and not gaining strength."],
  ["Fit", "How many of the theme's stocks pass at least 3 of the 4 LuxBoom checks: EMAs stacked 10 › 20 › 50 › 200, RSI 55 or higher, ADR above 4%, and volume 2× its 21-day average or more. Open a theme to see which checks each stock passes."],
  ["Ignition", "A cluster of LuxBoom signals: 3 or more GDs, or 2 or more GD Breakouts, across the theme's stocks in the last 5 sessions. The opened theme shows a 20-session signal timeline. The Ignition chip shows only these themes."],
  ["Market", "The banner at the top: Uptrend when Nifty 50 is above its 50- and 200-day EMAs and at least half of NSE stocks are above their 50-day EMA; Downtrend when Nifty is below both and fewer than 40% are; Mixed otherwise."],
  ["State age", "The number after the state, e.g. Leading · 20d, is how many sessions the theme has been in that state."],
  ["Rank line", "Add Rank under Columns, or open a theme and tap Rank: the line is the theme's rank over the last 12 weeks; higher is a better rank, green when it has improved."],
  ["Badges", "★ Leader: in the top 5 at each of the last three weekly readings. ⚡ Thrust: the share of stocks above their 20-day EMA went from under 30% to 60% or more within 10 sessions. ▲ Highs: more stocks at new 52-week highs than a week ago."],
  ["Early list", "Leaders in themes that are just turning, before the breakout. The theme is a rank jumper (⇧ Jumper: up 8 or more places in 4 weeks from the bottom half), accumulating (◔ Accumulating: 20 or more points more of its stocks above their 20-day EMA in 2 weeks while it still trails Nifty) or Emerging. The stock's RS line (its price ÷ Nifty 50) is at or within 5% of its 52-week high, its 10-day range is tight or its volume is drying up, and it has no GD Breakout yet."],
  ["Setups", "Stocks with a GD in the last 10 sessions and no GD Breakout yet, inside Emerging or Leading themes; strongest themes first."],
  ["In the screener", "On NSE, each stock shows its strongest theme as a small tag, coloured by the theme's state. The Strong themes filter keeps only stocks whose theme is Emerging or Leading."],
  ["Sort", "Strongest orders by strength; Rising puts the themes whose strength grew most over the last week first; Fit puts the themes with the largest share of stocks passing the checklist first; Move orders by the period's return. Tap a theme to see its stocks."],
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
        <BackToScreener label="Back to LuxBoom" />
        <h1>Help</h1>
        <p className="terms-meta">A quick guide to the signals, columns and filters.</p>

        <div className="terms-sections">
          <h2 id="around">Finding your way</h2>
          <p>
            <strong>Today</strong> is the page you start on: how healthy the market is, what is new, the strongest themes, your watch list and the best
            setups. Under them are companies about to report results (your watch list first), IPOs with their listing days (expected until NSE confirms them) and a position size helper, which works out how many shares keep a loss within your limit. Tap an IPO for its terms, a company health score out of 10 (from the prospectus figures; it describes the company and does not predict the price), bids, sales and profit, and from its last day of bidding a demand score of 1 to 10: how strongly institutions and large investors bid compared with past IPOs. It speaks of the first day only and isn&apos;t a recommendation. At the end, Gainers are the day&apos;s biggest risers on NSE; stocks under ₹20, SME stocks and thinly traded ones are left out. Tap anything to open it in full. <strong>Stocks</strong> holds the five lists: Green Dot (GD), Breakout (GD Breakout), Retest (RT),
            Strength (RS) and Scans. <strong>Themes</strong> shows which groups of stocks lead, and <strong>Chart</strong> opens the chart you looked at last.
          </p>
          <p>
            <strong>The market is Healthy, Mixed or Weak</strong> comes from five yes or no checks on all NSE stocks: new highs against lows, stocks up
            against down, big moves up against down, how many are above their 50 EMA, and how many are in a rising stage. Tap it to see each one&apos;s history.
          </p>

          <h2 id="signals">The two signals</h2>
          <p>
            <span className="mark-dot dark" aria-hidden="true" /> <strong>GD.</strong> LuxBoom&apos;s momentum signal printed on the
            daily chart. A dark dot forms while momentum is still below zero, earlier in a turn; a light dot forms once momentum is
            already positive.
          </p>
          <p>
            <DiamondMark size={11} /> <strong>GD Breakout.</strong> A later up day that closed above the high of the GD day. Each
            GD can break out once.
          </p>
          <p>
            <RetestMark size={11} /> <strong>RT (retest).</strong> A GD Breakout from the last 15 sessions (weeks, on Weekly) whose low
            came back within 1% of the 10 or 20 EMA, while every close stayed above the 50 EMA and the GD candle&apos;s low.{" "}
            <em>Retesting</em>: at the EMA, no close above the retest candle&apos;s high yet; <em>Trigger</em> is that high.{" "}
            <em>Bounced</em>: it has closed above it. <em>Inside ×N</em>: every candle since the breakout stayed inside the breakout
            candle&apos;s range (its high is then the trigger); <em>IB</em>: the latest candle is an inside bar. <em>Stop</em> is the GD
            candle&apos;s low, with its distance from the latest close.
          </p>
          <p>
            <strong>Tight (0–100)</strong> in the Retest list sorts the list, tightest first: ranges shrinking (the last 5 candles&apos;
            range against the 20 before), the last 3 closes close together (within 1.5%; 2% on Weekly, as in IBD&apos;s
            3-weeks-tight), a squeeze, inside candles and quiet volume. 60 or more passes the <em>Tight</em> filter. Setup tags:{" "}
            <em>NR7</em> the narrowest range of the last 7 candles; <em>SQZ</em> squeeze, Bollinger Bands inside the Keltner Channel;{" "}
            <em>DRY</em> volume dry-up, under 70% of its 20-day average or the lowest in 10 sessions; <em>PP</em> pocket pivot, an up
            day on more volume than any down day in the 10 before. A tight, quiet retest is the classic low-risk spot before a bounce;
            these are starting values, for study, not a recommendation.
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
            Every list keeps its filters behind one <strong>Filters</strong> button. The ones in use show beside it: tap one to take it off, or use{" "}
            <em>Clear all</em> inside. <strong>Columns</strong> chooses what the table shows; <em>Show all</em> brings every column, and your choice is kept on
            this device, separately for each list.
          </p>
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

          <h2 id="themes">Themes</h2>
          <p>
            A theme is a basket of related NSE stocks, such as Defence, Railways or IT Services. The Themes page shows how each basket
            is moving and, more usefully, whether its strength is building or fading.
          </p>
          <dl className="help-list">
            {THEMES.map(([term, text]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          <p>Theme readings update with each scan. They describe past price behaviour, for study, not a recommendation.</p>
          <p>
            <strong>Market mood</strong> (Today, tap the market line) is a 0–100 gauge of the whole market: under 30 extreme fear, 30–50
            fear, 50–70 greed, 70+ extreme greed. It averages five readings, each scored 0–100: momentum (Nifty&apos;s 30-day vs 90-day
            average), breadth (stocks up vs down over the last 5 sessions, with their volume), price strength (stocks at 52-week highs vs lows),
            volatility (India VIX against its 50-day average) and gold demand (gold&apos;s 20-day return against Nifty&apos;s). Tap
            &quot;What&apos;s driving it&quot; to see each one.
          </p>
          <p>
            <strong>Market health</strong> (the market line on Today) asks five yes / no questions about all NSE stocks: are more making 52-week highs
            than lows, are more going up than down, are more up 4% or more in a day than down 4% or more (each over the last 5 sessions), are at least half
            above their 50-day average, and are more in the rising stage than the falling one (Weinstein&apos;s four stages, on weekly candles). Four or five ticks is
            Healthy, two or three Mixed, fewer Weak. The small charts show how each has moved.
          </p>
          <p>
            <strong>The stage</strong> (top of the Themes page) shows all themes at once, in three views. Moves orders them from best to weakest over the
            chosen period; a stronger colour is a bigger move. Map and Strength show the last 20 sessions. Point at a theme, or tap it on a
            phone, to read its figures; press again to open it.
          </p>
          <p>
            <strong>Map</strong> shows every theme as a dot: to the right when it is ahead of Nifty over 1 month, higher when its strength rose over the last
            week. Themes usually travel clockwise, from Emerging to Leading, Fading and Lagging. Open the full map to see each path and a table, and press
            play to watch the last 20 sessions.
          </p>

          <h2 id="rs">RS</h2>
          <p>
            The Strength list applies the LuxRS indicator to every stock on the exchange, not only those with a GD, to find stocks
            gaining strength against the market. By default it shows stocks whose RS line made a new 52-week high.
          </p>
          <dl className="help-list">
            {RS.map(([term, text]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          <p>
            <strong>LuxRS / DVRS</strong>, first in the filter row, picks whose line the list reads; every filter and column works the same way
            on both. DVRS is the plain relative strength line (the stock against the benchmark, not adjusted for the 52-week high) with its
            21-day average. It opens on <strong>BG ↑</strong>: stocks whose line is above a rising average for the first day.{" "}
            <strong>BG</strong> lists all that are above one now, and <strong>Avg ↑</strong> those whose line crossed above its average that
            day. Its Trend and Momentum Scores come from the line itself, so they can differ from LuxRS&apos;s.
          </p>
          <p>RS readings update with each scan. They describe past price behaviour, for study, not a recommendation.</p>

          <h2 id="model-book">Model Book</h2>
          <p>
            Your own library of charts worth studying. On any stock&apos;s chart, press the book button (on phones: ⋯, then Model Book), pick the day, a folder
            and write what you learned. Open it later from the account menu (on phones: Menu): <strong>Study</strong> shows the chart as it stood that day, with
            nothing after it, and Play moves it forward one candle at a time. Each card shows the best rise and worst fall over the next 60 sessions (26 weeks
            on weekly charts, 12 months on monthly ones). You can keep up to 100 charts, and only you can see them.
          </p>
          <p>
            <strong>Big movers</strong>, beside your own charts, shows stocks that rose 40% or more within 60 sessions, and others that started the same way
            and didn&apos;t, with how each looked on the day. They are examples to study, not predictions.
          </p>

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
      <PagePhoneNav all={isDemo} member={false} />
    </div>
  );
}
