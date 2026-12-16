"use client";

import { AlertTriangle, Ban, Gauge, KeyRound, LogIn, RefreshCw, Search, ShieldCheck, ShieldAlert, Trash2, X } from "lucide-react";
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
    [30, "login_ok", "meera.trades", "198.51.100.7", null],
    [1600, "login_failed", "unknown", "192.0.2.77", "Wrong password"],
    [1700, "devtools_open", "vikramswing", "203.0.113.24", null],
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

const DAY = 24 * 3600_000;
const time = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
const dayLabel = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** "Today", "Yesterday" or "Mon, 14 Dec", in IST. */
function dayName(iso: string): string {
  const k = dayKey.format(new Date(iso));
  if (k === dayKey.format(new Date())) return "Today";
  if (k === dayKey.format(new Date(Date.now() - DAY))) return "Yesterday";
  return dayLabel.format(new Date(iso));
}

/** Admin → Security: a 24-hour overview, the most active sources, and the log grouped by day. */
export function AdminSecurity({ demo }: { demo: boolean }) {
  const [events, setEvents] = useState<SecurityEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"warn" | "all">("warn");
  const [kind, setKind] = useState("");
  const [query, setQuery] = useState("");
  const [clearing, setClearing] = useState(false);
  const [cleared, setCleared] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (demo) {
      setEvents(demoEvents());
      return;
    }
    setError(null);
    setLoading(true);
    const { data, error: e } = await createClient().from("security_events").select("*").not("event", "in", "(chart_view,chart_views_10)").order("at", { ascending: false }).limit(500);
    setLoading(false);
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

  const clearWarnings = async () => {
    if (!window.confirm("Delete every warning from the security log? Sign-ins and password changes stay. This can't be undone.")) return;
    setClearing(true);
    setCleared(null);
    const result = await clearSecurityWarnings().catch(() => ({ ok: false, message: "Couldn't clear the warnings. Try again in a moment." }));
    setClearing(false);
    setCleared(result.message);
    if (result.ok) await load();
  };

  const stats = useMemo(() => {
    const all = events ?? [];
    const now = Date.now();
    const inDay = (e: SecurityEvent, from: number, to: number) => {
      const t = Date.parse(e.at);
      return t >= now - to && t < now - from;
    };
    const day = all.filter((e) => inDay(e, 0, DAY));
    const prev = all.filter((e) => inDay(e, DAY, 2 * DAY));
    const count = (list: SecurityEvent[], f: (e: SecurityEvent) => boolean) => list.filter(f).length;
    const warn = (e: SecurityEvent) => WARNINGS.includes(e.event);
    const fails = (e: SecurityEvent) => e.event === "password_wrong" || e.event === "login_failed";
    // Who and where the warnings came from over the last 7 days.
    const week = all.filter((e) => warn(e) && Date.parse(e.at) >= now - 7 * DAY);
    const top = (key: "username" | "ip") => {
      const m = new Map<string, number>();
      for (const e of week) if (e[key]) m.set(e[key]!, (m.get(e[key]!) ?? 0) + 1);
      return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    };
    return {
      cards: [
        { key: "warn", label: "Warnings", icon: ShieldAlert, now: count(day, warn), was: count(prev, warn) },
        { key: "fail", label: "Failed passwords", icon: KeyRound, now: count(day, fails), was: count(prev, fails) },
        { key: "rate", label: "Rate limits hit", icon: Gauge, now: count(day, (e) => e.event === "rate_limited"), was: count(prev, (e) => e.event === "rate_limited") },
        { key: "deny", label: "Admin refusals", icon: Ban, now: count(day, (e) => e.event === "admin_denied"), was: count(prev, (e) => e.event === "admin_denied") },
        { key: "in", label: "Sign-ins", icon: LogIn, now: count(day, (e) => e.event === "login_ok"), was: count(prev, (e) => e.event === "login_ok"), calm: true },
      ],
      warnings: count(day, warn),
      members: top("username"),
      ips: top("ip"),
    };
  }, [events]);

  const q = query.trim().toLowerCase();
  const shown = (events ?? []).filter(
    (e) =>
      (view === "all" || WARNINGS.includes(e.event)) &&
      (!kind || e.event === kind) &&
      (!q || [e.username, e.ip, e.detail, EVENTS[e.event]?.label].some((v) => v?.toLowerCase().includes(q))),
  );
  const groups = useMemo(() => {
    const out: { day: string; rows: SecurityEvent[] }[] = [];
    for (const e of shown) {
      const d = dayName(e.at);
      if (out.at(-1)?.day !== d) out.push({ day: d, rows: [] });
      out.at(-1)!.rows.push(e);
    }
    return out;
  }, [shown]);
  const kinds = useMemo(() => [...new Set((events ?? []).map((e) => e.event))].sort((a, b) => (EVENTS[a]?.label ?? a).localeCompare(EVENTS[b]?.label ?? b)), [events]);
  const member = (u: string) => `@${u.replace(/^@+/, "")}`;

  return (
    <section className="admin-panel sx" aria-labelledby="security-title">
      <header className="sx-head">
        <div>
          <h2 id="security-title">Security</h2>
          <p className="sx-sub">Sign-ins, failed password checks, rate limits and refused admin actions, with the member and IP.</p>
        </div>
        <div className="sx-actions">
          <button type="button" className="button" onClick={() => void load()} disabled={loading} aria-label="Refresh the log">
            <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" className={loading ? "sx-spin" : undefined} />
            <span className="sx-hide-sm">Refresh</span>
          </button>
          <button type="button" className="button danger-outline" onClick={() => void clearWarnings()} disabled={clearing || demo}>
            <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
            {clearing ? "Clearing…" : "Clear warnings"}
          </button>
        </div>
      </header>

      {cleared && <p className="notice" role="status">{cleared}</p>}
      {error && <p className="notice" role="alert">{error}</p>}

      {events !== null && (
        <div className={stats.warnings ? "sx-status warn" : "sx-status ok"} role="status">
          {stats.warnings ? <AlertTriangle size={20} strokeWidth={2} aria-hidden="true" /> : <ShieldCheck size={20} strokeWidth={2} aria-hidden="true" />}
          <div>
            <strong>{stats.warnings ? `${stats.warnings} warning${stats.warnings === 1 ? "" : "s"} in the last 24 hours` : "All clear in the last 24 hours"}</strong>
            <span>
              {stats.warnings ? "Check the members and IPs below; repeated hits from one IP are worth a look." : "No failed passwords, rate limits or refused admin actions."} Password changes: 5 tries per 10
              minutes; terms answers: 10.
            </span>
          </div>
        </div>
      )}

      <ul className="sx-cards" aria-label="Last 24 hours">
        {stats.cards.map((c) => {
          const Icon = c.icon;
          const d = c.now - c.was;
          return (
            <li key={c.key} className={!c.calm && c.now ? "sx-card hot" : "sx-card"}>
              <span className="sx-card-icon" aria-hidden="true">
                <Icon size={18} strokeWidth={1.9} />
              </span>
              <span className="sx-card-label">{c.label}</span>
              <strong className="sx-card-num">{events === null ? "–" : c.now}</strong>
              <span className="sx-card-delta">{events === null ? "\u00a0" : d === 0 ? "Same as the day before" : `${d > 0 ? "+" : "−"}${Math.abs(d)} vs the day before`}</span>
            </li>
          );
        })}
      </ul>

      <div className="sx-grid">
        <div className="sx-log">
          <div className="sx-tools">
            <div className="segmented" role="group" aria-label="Show">
              <button type="button" aria-pressed={view === "warn"} onClick={() => setView("warn")}>Warnings</button>
              <button type="button" aria-pressed={view === "all"} onClick={() => setView("all")}>Everything</button>
            </div>
            <select className="sx-select" aria-label="Event type" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">All event types</option>
              {kinds.map((k) => (
                <option key={k} value={k}>{EVENTS[k]?.label ?? k}</option>
              ))}
            </select>
            <label className="search admin-search sx-search">
              <span className="sr-only">Search the security log</span>
              <Search size={16} strokeWidth={1.75} aria-hidden="true" />
              <input type="search" placeholder="Member, IP or detail" value={query} onChange={(e) => setQuery(e.target.value)} />
              {query && (
                <button type="button" className="sx-clear" aria-label="Clear the search" onClick={() => setQuery("")}>
                  <X size={14} strokeWidth={2} aria-hidden="true" />
                </button>
              )}
            </label>
          </div>

          {events === null ? (
            <TableLoader label="Loading the security log" />
          ) : shown.length === 0 ? (
            <div className="sx-empty">
              <ShieldCheck size={28} strokeWidth={1.6} aria-hidden="true" />
              <p>
                {!events.length
                  ? "Nothing logged yet."
                  : view === "warn" && !q && !kind
                    ? "No warnings. Sign-ins, password changes and admin actions are under Everything."
                    : "No events match."}
              </p>
            </div>
          ) : (
            groups.map((g) => (
              <section key={g.day} className="sx-day" aria-label={g.day}>
                <h3 className="sx-day-title">
                  {g.day} <span>{g.rows.length}</span>
                </h3>
                <ol className="sx-rows">
                  {g.rows.map((e) => {
                    const meta = EVENTS[e.event] ?? { label: e.event, warn: false };
                    return (
                      <li key={e.id} className={meta.warn ? "sx-row warn" : "sx-row"}>
                        <span className="sx-dot" aria-hidden="true" />
                        <div className="sx-row-main">
                          <span className="sx-row-what">{meta.label}</span>
                          <span className="sx-row-who">
                            {e.username ? (
                              <button type="button" className="sx-link" onClick={() => setQuery(e.username!)} title="Show only this member">
                                {member(e.username)}
                              </button>
                            ) : (
                              <span className="sx-muted">No member</span>
                            )}
                            {e.ip && (
                              <button type="button" className="sx-link mono" onClick={() => setQuery(e.ip!)} title="Show only this IP">
                                {e.ip}
                              </button>
                            )}
                          </span>
                          {e.detail && <span className="sx-row-detail">{e.detail}</span>}
                        </div>
                        <time className="sx-time" dateTime={e.at} title={stamp.format(new Date(e.at))}>
                          {time.format(new Date(e.at))}
                        </time>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))
          )}
        </div>

        <aside className="sx-side" aria-label="Most warnings, last 7 days">
          {[
            { title: "Members with most warnings", list: stats.members, fmt: member },
            { title: "IPs with most warnings", list: stats.ips, fmt: (v: string) => v },
          ].map((b) => (
            <div key={b.title} className="sx-box">
              <h3>{b.title}</h3>
              <p className="sx-box-note">Last 7 days · tap to filter</p>
              {b.list.length === 0 ? (
                <p className="sx-muted">None</p>
              ) : (
                <ol className="sx-top">
                  {b.list.map(([k, n]) => (
                    <li key={k}>
                      <button type="button" className="sx-top-item" onClick={() => setQuery(k)}>
                        <span className={b.fmt === member ? "" : "mono"}>{b.fmt(k)}</span>
                        <span className="sx-bar" style={{ ["--w" as string]: `${(n / b.list[0][1]) * 100}%` }} aria-hidden="true" />
                        <strong>{n}</strong>
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ))}
        </aside>
      </div>
    </section>
  );
}
