import type { ThemeFeed } from "@/lib/themes";

export const MOODS = [
  { from: 70, key: "xgreed", label: "Extreme greed" },
  { from: 50, key: "greed", label: "Greed" },
  { from: 30, key: "fear", label: "Fear" },
  { from: 0, key: "xfear", label: "Extreme fear" },
] as const;

/** LuxBoom's market mood, 0–100: NSE breadth (above 50 / 200 EMA), Nifty's trend, and how many themes lead. */
function moodScore(feed: ThemeFeed): number | null {
  const m = feed.market;
  if (!m || m.above50 == null) return null;
  const above200 = m.above200 ?? m.above50;
  const trend = (Number(m.niftyAbove50) + Number(m.niftyAbove200)) * 50;
  const themes = feed.themes.length ? (feed.themes.filter((t) => t.state === "leading" || t.state === "emerging").length / feed.themes.length) * 100 : 50;
  return Math.round(Math.max(0, Math.min(100, m.above50 * 0.35 + above200 * 0.25 + trend * 0.2 + themes * 0.2)));
}

/** The scanner's five-factor mood when it has one; otherwise worked out here from breadth and themes. */
export function moodOf(feed: ThemeFeed) {
  const score = feed.market?.mood ? feed.market.mood.score : moodScore(feed);
  return score == null ? null : { score, ...(MOODS.find((z) => score >= z.from) ?? MOODS[3]) };
}
