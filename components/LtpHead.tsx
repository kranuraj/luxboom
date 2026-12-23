import { type LiveQuotes, liveTime } from "@/lib/live-shared";

/** "LTP", with the time of the NSE prices shown, when they are newer than the scan. */
export function LtpHead({ live, label = "LTP" }: { live: LiveQuotes | null; label?: string }) {
  if (!live) return <>{label}</>;
  return (
    <span className="ltp-head" title={`NSE prices as of ${liveTime(live)} IST, refreshed about every 15 minutes`}>
      {label} <span className="ltp-at">{liveTime(live)}</span>
    </span>
  );
}
