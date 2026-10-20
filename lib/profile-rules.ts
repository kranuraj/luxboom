export const TV_USERNAME = /^[A-Za-z0-9_.-]{2,40}$/;

/** Cleans and checks the profile fields; returns an error message or the cleaned values. */
export function checkProfile(formData: FormData): { error: string } | { name: string; tradingview: string } {
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  const tradingview = String(formData.get("tradingview") ?? "").trim().replace(/^@/, "");
  if (name.length === 1) return { error: "Enter your full name, or leave it empty." };
  if (!TV_USERNAME.test(tradingview)) {
    return { error: "Enter your TradingView username: letters, numbers, dots, dashes or underscores, no spaces." };
  }
  return { name, tradingview };
}
