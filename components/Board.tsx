"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { REFRESH_COOLDOWN_MS } from "@/lib/config";
import { dayLabel, timeIST } from "@/lib/dates";
import type { Exchange, FeedMeta } from "@/lib/types";

const STORAGE_KEY = "luxboom:last-refresh";

function readLast(): number {
  try {
    return Number(window.localStorage.getItem(STORAGE_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeLast(at: number) {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(at));
  } catch {
    // Private mode: the cooldown still holds for this page view.
  }
}

function formatWait(ms: number) {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

type Props = {
  exchange: Exchange;
  session: string | null;
  today: string;
  dots: number;
  breakouts: number;
  meta: FeedMeta | null;
};

export function Board({ exchange, session, today, dots, breakouts, meta }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [last, setLast] = useState(0);
  const [now, setNow] = useState(0);

  useEffect(() => {
    setLast(readLast());
    setNow(Date.now());
  }, []);

  const wait = last ? Math.max(0, last + REFRESH_COOLDOWN_MS - now) : 0;

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [wait > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = () => {
    const at = Date.now();
    writeLast(at);
    setLast(at);
    setNow(at);
    startTransition(() => router.refresh());
  };

  // Counts are for the latest session, which is not today on weekends and holidays.
  const sessionLabel = session ? dayLabel(session, today) : "No signals yet";
  const status = meta ? (meta.status === "confirmed" ? "Confirmed" : "Provisional") : null;

  return (
    <section className="board" aria-label="Latest session">
      <div className="wrap board-inner">
        <div className="board-meta">
          <span className="board-label">
            {exchange} · {sessionLabel}
          </span>
          <span className="board-label">
            {meta ? (
              <>
                Updated <span className="board-clock">{timeIST(meta.updatedAt)} IST</span>
                {status && <> · {status}</>}
              </>
            ) : (
              "Not updated yet"
            )}
          </span>
        </div>

        <div className="board-row">
          <div className="board-stat">
            <span className="board-figure">{dots}</span>
            <span className="board-label">Green dots</span>
          </div>
          <span className="board-divider" aria-hidden="true" />
          <div className="board-stat">
            <span className="board-figure">{breakouts}</span>
            <span className="board-label">Diamonds</span>
          </div>

          <button
            type="button"
            className="refresh"
            onClick={refresh}
            disabled={pending || wait > 0}
            aria-label={wait > 0 ? `Refresh available in ${formatWait(wait)}` : "Refresh data"}
            title={wait > 0 ? "You can refresh once every 5 minutes" : "Refresh data"}
          >
            {wait > 0 && !pending ? (
              <span aria-hidden="true">{formatWait(wait)}</span>
            ) : (
              <RefreshCw size={16} strokeWidth={1.75} className={pending ? "spin" : undefined} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
