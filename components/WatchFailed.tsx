"use client";

import { retryWatchlists } from "@/lib/watchlist";

/** The saved list couldn't be read: say so (it isn't empty), with a way to try again. */
export function WatchFailed({ className }: { className: string }) {
  return (
    <p className={className} role="alert">
      Couldn&apos;t load your watch list. Your stocks are still saved.{" "}
      <button type="button" className="button" onClick={() => void retryWatchlists()}>
        Try again
      </button>
    </p>
  );
}
