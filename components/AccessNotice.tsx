"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";

/** "25 November 2026" from "2026-11-25". */
export function longDay(ymd: string): string {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));
}

/** A small calendar with an hourglass: the picture on the access pop-ups. */
function Art({ ended }: { ended: boolean }) {
  const accent = ended ? "var(--danger)" : "#f5a524";
  return (
    <svg className="an-art" viewBox="0 0 96 96" width="88" height="88" aria-hidden="true">
      <circle cx="48" cy="48" r="44" fill={accent} opacity="0.12" />
      <rect x="22" y="26" width="44" height="42" rx="7" fill="var(--bg)" stroke="var(--ink-3)" strokeWidth="2.5" />
      <rect x="22" y="26" width="44" height="11" rx="5" fill={accent} opacity="0.85" />
      <line x1="32" y1="21" x2="32" y2="31" stroke="var(--ink-3)" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="56" y1="21" x2="56" y2="31" stroke="var(--ink-3)" strokeWidth="2.5" strokeLinecap="round" />
      {[0, 1, 2].map((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={29 + c * 11} y={43 + r * 8} width="6" height="4" rx="1.5" fill="var(--ink-3)" opacity={r === 2 && c === 2 ? 0 : 0.35} />))}
      <g transform="translate(58 52)">
        <circle cx="12" cy="12" r="14" fill="var(--bg)" stroke={accent} strokeWidth="2.5" />
        <path d="M6 4h12M6 20h12M8 4c0 5 8 6 8 8s-8 3-8 8M16 4c0 5-8 6-8 8s8 3 8 8" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/**
 * The pop-up about a member's access: "ended" (on the sign-in page, after an expired member was
 * signed out) or "soon" (a few days before the end date). Closes with ×, Esc, the button or a tap outside.
 */
export function AccessNotice({ kind, date, daysLeft, onClose }: { kind: "ended" | "soon"; date: string; daysLeft?: number; onClose: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    card.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const ended = kind === "ended";
  const when = daysLeft === 0 ? "today" : daysLeft === 1 ? "tomorrow" : `in ${daysLeft} days`;
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut
    <div className="an-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={card} tabIndex={-1} className="an-card" role="dialog" aria-modal="true" aria-labelledby="an-title">
        <button type="button" className="an-x" aria-label="Close" onClick={onClose}>
          <X size={18} strokeWidth={2} aria-hidden="true" />
        </button>
        <Art ended={ended} />
        <h2 id="an-title">{ended ? "Your access has ended" : `Your access ends ${when}`}</h2>
        <p>
          {ended ? (
            <>
              Your LuxBoom membership ended on <strong>{longDay(date)}</strong>. Please contact the admin to renew it. Once it&apos;s
              renewed, sign in again; your watch lists, drawings and settings are kept.
            </>
          ) : (
            <>
              Your LuxBoom membership is valid until <strong>{longDay(date)}</strong>. To keep using LuxBoom without a break, please
              contact the admin for a renewal.
            </>
          )}
        </p>
        <button type="button" className="button primary an-ok" onClick={onClose}>
          {ended ? "OK" : "Got it"}
        </button>
      </div>
    </div>
  );
}
