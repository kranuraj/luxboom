"use client";

import { RefreshCw, Search, Trash2 } from "lucide-react";
import { clearSecurityWarnings } from "@/app/admin/actions";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TableLoader } from "@/components/TableLoader";
import { createClient } from "@/lib/supabase/client";

type SecurityEvent = {
  id: number;
  at: string;
  event: string;
  user_id: string | null;
  username: string | null;
  ip: string | null;
  detail: string | null;
};

/** Friendly names, and which events count as warnings. */
const EVENTS: Record<string, { label: string; warn: boolean }> = {
  password_wrong: { label: "Wrong current password", warn: true },
  rate_limited: { label: "Rate limit hit", warn: true },
  device_limit: { label: "Sign-in refused: 3rd device", warn: true },
  copy_attempt: { label: "Copy attempt blocked", warn: true },
  devtools_open: { label: "Developer tools opened", warn: true },
  screenshot_key: { label: "Screenshot key pressed", warn: true },
  login_failed: { label: "Sign-in failed", warn: true },
  login_ok: { label: "Signed in", warn: false },
  admin_denied: { label: "Admin action refused", warn: true },
  password_changed: { label: "Password changed", warn: false },
  password_attempt: { label: "Password change attempt", warn: false },
  terms_answer: { label: "Terms answered", warn: false },
  admin_action: { label: "Admin action", warn: false },
  signed_out_elsewhere: { label: "Signed out on another device", warn: false },
};

const WARNINGS = Object.entries(EVENTS).filter(([, e]) => e.warn).map(([k]) => k);

const stamp = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
  timeZone: "Asia/Kolkata",
});

function demoEvents(): SecurityEvent[] {
  const now = Date.now();
  const rows: [number, string, string | null, string | null, string | null][] = [
    [6, "password_wrong", "vikramswing", "203.0.113.24", null],
    [7, "password_wrong", "vikramswing", "203.0.113.24", null],
    [8, "rate_limited", "vikramswing", "203.0.113.24", "password_attempt: over 5 in 10 min"],
    [55, "password_changed", "meera.trades", "198.51.100.7", null],
    [190, "admin_denied", "rahulk", "198.51.100.42", "Admin action refused: not an admin"],
    [600, "terms_answer", "rahulk", "198.51.100.42", null],
  ];
  return rows.map(([minsAgo, event, username, ip, detail], i) => ({
    id: i + 1,
    at: new Date(now - minsAgo * 60_000).toISOString(),
    event,
    user_id: null,
    username,
    ip,
    detail,
  }));
}

/** Admin → Security: the security log, newest first, with a 24-hour summary of warnings. */
export function AdminSecurity({ demo }: { demo: boolean }) {
  const [events, setEvents] = useState<SecurityEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warningsOnly, setWarningsOnly] = useState(true);
  const [query, setQuery] = useState("");
  const [clearing, setClearing] = useState(false);
  const [cleared, setCleared] = useState<string | null>(null);

  const clearWarnings = async () => {
    if (!window.confirm("Delete every warning from the security log? Sign-ins and password changes stay. This can't be undone.")) return;
    setClearing(true);
    setCleared(null);
    const result = await clearSecurityWarnings().catch(() => ({ ok: false, message: "Couldn't clear the warnings. Try again in a moment." }));
    setClearing(false);
    setCleared(result.message);
    if (result.ok) await load();
  };

  const load = useCallback(async () => {
    if (demo) {
      setEvents(demoEvents());
      return;
    }
    setError(null);
    const { data, error: e } = await createClient().from("security_events").select("*").not("event", "in", "(chart_view,chart_views_10)").order("at", { ascending: false }).limit(500);
    if (e) {
      setError("Couldn't load the security log. Run supabase/security-log.sql in Supabase if you haven't yet.");
      setEvents([]);
      return;
    }
    setEvents((data ?? []) as SecurityEvent[]);
  }, [demo]);

  useEffect(() => {
    void load();
  }, [load]);

  const dayAgo = Date.now() - 24 * 3600_000;
  const summary = useMemo(() => {
    const recent = (events ?? []).filter((e) => Date.parse(e.at) >= dayAgo);
    return {
      wrong: recent.filter((e) => e.event === "password_wrong").length,
      limited: recent.filter((e) => e.event === "rate_limited").length,
      denied: recent.filter((e) => e.event === "admin_denied").length,
    };
  }, [events, dayAgo]);

  const q = query.trim().toLowerCase();
  const shown = (events ?? []).filter(
    (e) => (!warningsOnly || WARNINGS.includes(e.event)) && (!q || [e.username, e.ip, e.detail].some((v) => v?.toLowerCase().includes(q))),
  );

  return (
    <section className="admin-panel" aria-labelledby="security-title">
      <div className="terms-admin-head">
        <div>
          <h2 id="security-title">Security</h2>
          <p className="admin-hint">
            Failed password checks, rate-limit hits and refused admin actions are logged here with the member and IP. Password
            changes are limited to 5 tries per 10 minutes, terms answers to 10.
          </p>
        </div>
        <div className="security-actions">
          <button type="button" className="button" onClick={() => void load()}>
            <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />
            Refresh
          </button>
          <button type="button" className="button danger-outline" onClick={() => void clearWarnings()} disabled={clearing}>
            <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
            {clearing ? "Clearing…" : "Clear warnings"}
          </button>
        </div>
      </div>
      {cleared && (
        <p className="notice" role="status">
          {cleared}
        </p>
      )}

      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}

      <dl className="security-summary" aria-label="Last 24 hours">
        <div className={summary.wrong ? "warn" : undefined}>
          <dt>Wrong passwords</dt>
          <dd>{summary.wrong}</dd>
        </div>
        <div className={summary.limited ? "warn" : undefined}>
          <dt>Rate limits hit</dt>
          <dd>{summary.limited}</dd>
        </div>
        <div className={summary.denied ? "warn" : undefined}>
          <dt>Admin refusals</dt>
          <dd>{summary.denied}</dd>
        </div>
        <p className="security-summary-note">Last 24 hours</p>
      </dl>

      <div className="admin-tools">
        <label className="search admin-search">
          <span className="sr-only">Search the security log</span>
          <Search size={16} strokeWidth={1.75} aria-hidden="true" />
          <input type="search" placeholder="Search member, IP or detail" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <button type="button" className="chip" aria-pressed={warningsOnly} onClick={() => setWarningsOnly((v) => !v)}>
          Warnings only
        </button>
      </div>

      {events === null ? (
        <TableLoader label="Loading the security log" />
      ) : shown.length === 0 ? (
        <p className="quiet">
          {!events.length
            ? "Nothing logged yet."
            : warningsOnly && !q
              ? `No warnings. ${events.length} other event${events.length === 1 ? "" : "s"} (sign-ins, password changes, admin actions) are hidden: switch off "Warnings only" to see them.`
              : "No events match."}
        </p>
      ) : (
        <div className="terms-log-scroll">
          <table className="terms-log">
            <thead>
              <tr>
                <th scope="col">When (IST)</th>
                <th scope="col">Event</th>
                <th scope="col">Member</th>
                <th scope="col">IP</th>
                <th scope="col">Detail</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e) => {
                const meta = EVENTS[e.event] ?? { label: e.event, warn: false };
                return (
                  <tr key={e.id}>
                    <td className="nowrap">{stamp.format(new Date(e.at))}</td>
                    <td>
                      <span className={meta.warn ? "log-pill declined" : "log-pill agreed"}>{meta.label}</span>
                    </td>
                    <td>{e.username ? `@${e.username.replace(/^@+/, "")}` : "—"}</td>
                    <td className="nowrap mono">{e.ip ?? "—"}</td>
                    <td>{e.detail ?? ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
