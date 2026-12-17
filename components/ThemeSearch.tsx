"use client";

import { chartUrl } from "@/lib/chart/url";
import { pickChart } from "@/components/ChartPicker";
import { ChartCandlestick, ChevronLeft, Clock, Search, X } from "lucide-react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AdrPill } from "@/components/AdrPill";
import { EmaOrder } from "@/components/EmaOrder";
import { RsiPill } from "@/components/RsiPill";
import { shortDate } from "@/lib/dates";
import { fetchElsewhere, type Elsewhere } from "@/lib/elsewhere";
import { parseOrder } from "@/lib/ema";
import { FIT_CHECKS, STATE_LABEL, type Theme, type ThemeStock } from "@/lib/themes";
import { useModalFocus } from "@/lib/use-modal-focus";

type Pick = { stock: ThemeStock; theme: Theme };
type Hit = { kind: "theme"; theme: Theme } | { kind: "stock"; symbol: string; name: string; themes: Theme[] };

const RECENT_KEY = "lb_theme_search";
const MAX_HITS = 6;

const pct = (n: number | null | undefined) => (n == null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(2)}%`);
const tone = (n: number | null | undefined) => (n == null || n === 0 ? "" : n > 0 ? "up" : "down");

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;

function readRecent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}
function remember(q: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([q, ...readRecent().filter((r) => r !== q)].slice(0, 5)));
  } catch {
    // Private mode: no recent searches.
  }
}

/**
 * Search on the Themes tab: themes by name, stocks by symbol or company. A theme jumps to its row;
 * a stock opens a card with its themes, where it stands in each, its readings and its signals.
 */
export function ThemeSearch({
  themes,
  setups,
  early,
  isAdmin,
  demo,
  onTheme,
}: {
  themes: Theme[];
  setups: Pick[];
  early: (Pick & { why: string })[];
  isAdmin: boolean;
  demo: boolean;
  onTheme: (id: number) => void;
}) {
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState(false);
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const [card, setCard] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // Every theme stock once, with all the themes it belongs to.
  const stocks = useMemo(() => {
    const m = new Map<string, { symbol: string; name: string; themes: Theme[] }>();
    for (const t of themes)
      for (const s of t.stocks) {
        const e = m.get(s.symbol) ?? { symbol: s.symbol, name: s.name, themes: [] };
        e.themes.push(t);
        m.set(s.symbol, e);
      }
    return m;
  }, [themes]);

  const term = q.trim().toUpperCase();
  const hits = useMemo<Hit[]>(() => {
    if (!term) return [];
    const t = themes
      .filter((x) => x.name.toUpperCase().includes(term))
      .sort((a, b) => a.rank - b.rank)
      .slice(0, 3)
      .map((theme) => ({ kind: "theme" as const, theme }));
    const s = [...stocks.values()]
      .filter((x) => x.symbol.includes(term) || x.name.toUpperCase().includes(term))
      // Symbol matches first, then exact-start matches, then the rest A–Z.
      .sort((a, b) => Number(b.symbol.startsWith(term)) - Number(a.symbol.startsWith(term)) || a.symbol.localeCompare(b.symbol))
      .slice(0, MAX_HITS - t.length)
      .map((x) => ({ kind: "stock" as const, ...x }));
    return [...t, ...s];
  }, [term, themes, stocks]);

  // "/" jumps to the search box on a computer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== "/" || el.closest("input, textarea, select, [contenteditable='true']")) return;
      e.preventDefault();
      input.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const choose = (h: Hit) => {
    remember(h.kind === "theme" ? h.theme.name : h.symbol);
    setQ("");
    setFocus(false);
    input.current?.blur();
    if (h.kind === "theme") onTheme(h.theme.id);
    else {
      setCard(h.symbol);
      // Phones: fold the search box away behind the card.
      document.documentElement.classList.remove("search-open");
    }
  };

  const fromRecent = (r: string) => {
    const t = themes.find((x) => x.name === r);
    if (t) return choose({ kind: "theme", theme: t });
    const s = stocks.get(r);
    if (s) return choose({ kind: "stock", ...s });
    setQ(r);
  };

  const showList = focus && (term ? true : recent.length > 0);
  const missing = term.length >= 2 && hits.length === 0;

  return (
    <>
      <div className="theme-search">
        <label className="search">
          <span className="sr-only">Search themes and stocks</span>
          <Search size={16} strokeWidth={1.75} aria-hidden="true" />
          <input
            ref={input}
            type="search"
            role="combobox"
            aria-expanded={showList}
            aria-controls="theme-search-list"
            aria-autocomplete="list"
            aria-activedescendant={showList && hits[active] ? `theme-hit-${active}` : undefined}
            placeholder="Search"
            value={q}
            autoComplete="off"
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onFocus={() => {
              setRecent(readRecent());
              setFocus(true);
            }}
            onBlur={() => window.setTimeout(() => setFocus(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, hits.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter" && hits[active]) {
                e.preventDefault();
                choose(hits[active]);
              } else if (e.key === "Escape") {
                setQ("");
                input.current?.blur();
              }
            }}
          />
        </label>
        {showList && (
          <div className="theme-search-pop" id="theme-search-list" role="listbox" aria-label="Search results">
            {!term ? (
              <>
                <p className="ts-group">Recent</p>
                {recent.map((r) => (
                  <button key={r} type="button" className="ts-hit" onMouseDown={(e) => e.preventDefault()} onClick={() => fromRecent(r)}>
                    <Clock size={13} aria-hidden="true" />
                    <strong>{r}</strong>
                  </button>
                ))}
              </>
            ) : missing ? (
              <p className="ts-empty">
                Not in any theme basket.
                {isAdmin && (
                  <>
                    {" "}
                    <Link href="/admin">Add it in Admin → Settings → Themes</Link>
                  </>
                )}
              </p>
            ) : (
              hits.map((h, i) => {
                const first = i === 0 || hits[i - 1].kind !== h.kind;
                return (
                  <div key={h.kind === "theme" ? `t${h.theme.id}` : h.symbol}>
                    {first && <p className="ts-group">{h.kind === "theme" ? "Themes" : "Stocks"}</p>}
                    <button
                      id={`theme-hit-${i}`}
                      type="button"
                      role="option"
                      aria-selected={i === active}
                      className="ts-hit"
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => choose(h)}
                    >
                      {h.kind === "theme" ? (
                        <>
                          <strong>{h.theme.name}</strong>
                          <span className={`ts-state state-${h.theme.state}`}>{STATE_LABEL[h.theme.state]}</span>
                          <span className="ts-meta">#{h.theme.rank} · {h.theme.score}</span>
                        </>
                      ) : (
                        <>
                          <strong>{h.symbol}</strong>
                          <span className="ts-name">{h.name}</span>
                          <span className="ts-meta">{h.themes.map((t) => t.name).join(", ")}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
      <StockCard demo={demo} symbol={card} themes={themes} setups={setups} early={early} onClose={() => setCard(null)} onTheme={(id) => (setCard(null), onTheme(id))} />
    </>
  );
}

function StockCard({
  demo,
  symbol,
  themes,
  setups,
  early,
  onClose,
  onTheme,
}: {
  demo: boolean;
  symbol: string | null;
  themes: Theme[];
  setups: Pick[];
  early: (Pick & { why: string })[];
  onClose: () => void;
  onTheme: (id: number) => void;
}) {
  const open = symbol != null;
  const [elsewhere, setElsewhere] = useState<Elsewhere | null>(null);
  useEffect(() => {
    setElsewhere(null);
    if (!symbol) return;
    let live = true;
    fetchElsewhere(symbol, demo).then(
      (e) => live && setElsewhere(e),
      () => live && setElsewhere({ rt: null, rs: null }),
    );
    return () => {
      live = false;
    };
  }, [symbol, demo]);
  const panel = useRef<HTMLDivElement>(null);
  useModalFocus(open, panel);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  const homes = themes.filter((t) => t.stocks.some((s) => s.symbol === symbol)).sort((a, b) => a.rank - b.rank);
  const s = homes[0]?.stocks.find((x) => x.symbol === symbol);
  const setup = setups.find((x) => x.stock.symbol === symbol);
  const earlyHit = early.find((x) => x.stock.symbol === symbol);

  // Rendered at the end of the page, so nothing on it (top bar, tab bar, pinned filters) can cover it.
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="drawer" data-open={open} aria-hidden={!open} inert={!open}>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut */}
      <div className="drawer-scrim" onClick={onClose} />
      <div className="drawer-panel timeline-panel stock-card" role="dialog" aria-modal="true" aria-labelledby="stock-card-title" ref={panel}>
        {open && s && (
          <>
            <div className="drawer-head sc-head">
              <button type="button" className="sc-back" onClick={onClose}>
                <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
                Back
              </button>
              <div>
                <h2 id="stock-card-title">{s.symbol}</h2>
                <p className="rotation-sub">{s.name}</p>
              </div>
              <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="sc-body">
              <div className="sc-price">
                <strong>{s.close == null ? "—" : `₹${s.close.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</strong>
                <span className={tone(s.ret.d)}>{pct(s.ret.d)} today</span>
                <span className={tone(s.ret.m)}>{pct(s.ret.m)} 1M</span>
                <Link className="sc-chart" href={chartUrl("NSE", s.symbol)} prefetch={false} onClick={(e) => pickChart(e, "NSE", s.symbol)}>
                  Open chart <ChartCandlestick size={14} aria-hidden="true" />
                </Link>
              </div>

              <dl className="sc-facts">
                <div>
                  <dt>EMA order</dt>
                  <dd>
                    <EmaOrder order={parseOrder(s.emaOrder)} />
                  </dd>
                </div>
                <div>
                  <dt>ADR %</dt>
                  <dd>
                    <AdrPill value={s.adr ?? null} />
                  </dd>
                </div>
                <div>
                  <dt>RSI</dt>
                  <dd>
                    <RsiPill value={s.rsi} />
                  </dd>
                </div>
                <div>
                  <dt>Volume</dt>
                  <dd>{s.rvol == null ? "—" : `${s.rvol.toFixed(1)}×`}</dd>
                </div>
                <div>
                  <dt>52W high</dt>
                  <dd>{s.newHigh ? "New high (5 sessions)" : "—"}</dd>
                </div>
              </dl>

              {s.checks && (
                <p className="sc-checks">
                  {FIT_CHECKS.map(([k, label, hint]) => (
                    <span key={k} className={s.checks![k] ? "on" : ""} title={hint}>
                      {s.checks![k] ? "✓" : "✗"} {label}
                    </span>
                  ))}
                </p>
              )}

              <h3>Signals</h3>
              <ul className="sc-signals">
                <li>{s.breakout ? `GD Breakout ${shortDate(s.breakout)}` : s.dot ? `GD ${shortDate(s.dot)}` : "No GD or GD Breakout in the last 10 sessions"}</li>
                {setup && <li className="on">In today&apos;s Setups ({setup.theme.name})</li>}
                {earlyHit && <li className="on">In today&apos;s Early list · {earlyHit.why}</li>}
              </ul>

              <h3>Elsewhere in LuxBoom</h3>
              {!elsewhere ? (
                <div className="skeleton-row" />
              ) : (
                <ul className="sc-signals sc-elsewhere">
                  <li>
                    <Link href="/?tab=rt">RT</Link>
                    {elsewhere.rt ? (
                      <span className={`rt-pill ${elsewhere.rt.status}`}>
                        {elsewhere.rt.status === "bounced" ? "Bounced" : "Retesting"} · {elsewhere.rt.ema} EMA
                        {elsewhere.rt.touchDate ? ` · ${shortDate(elsewhere.rt.touchDate)}` : ""}
                      </span>
                    ) : (
                      <span className="sc-dim">Not retesting</span>
                    )}
                  </li>
                  <li>
                    <Link href="/?tab=rs">RS</Link>
                    {elsewhere.rs ? (
                      <span>
                        Trend <strong>{elsewhere.rs.ts == null ? "—" : elsewhere.rs.ts.toFixed(1)}</strong>
                        {elsewhere.rs.rsNh && <span className="sc-tag on">RS new high</span>}
                        {elsewhere.rs.bg && <span className="sc-tag on">Bullish</span>}
                        <span className="sc-dim"> · {shortDate(elsewhere.rs.day)}</span>
                      </span>
                    ) : (
                      <span className="sc-dim">Not on the RS list</span>
                    )}
                  </li>
                </ul>
              )}

              <h3>Themes</h3>
              <ul className="sc-themes">
                {homes.map((t) => {
                  const ranked = [...t.stocks].sort((a, b) => (b.ret.m ?? -1e9) - (a.ret.m ?? -1e9));
                  const place = ranked.findIndex((x) => x.symbol === symbol) + 1;
                  const peers = [...t.stocks]
                    .filter((x) => x.symbol !== symbol)
                    .sort((a, b) => (b.fit ?? 0) - (a.fit ?? 0) || (b.ret.m ?? -1e9) - (a.ret.m ?? -1e9))
                    .slice(0, 3);
                  return (
                    <li key={t.id}>
                      <button type="button" className="sc-theme" onClick={() => onTheme(t.id)}>
                        <strong>{t.name}</strong>
                        <span className={`ts-state state-${t.state}`}>{STATE_LABEL[t.state]}</span>
                        <span className="ts-meta">
                          #{t.rank} · score {t.score}
                        </span>
                      </button>
                      <p className="sc-place">
                        {place ? `${ordinal(place)} of ${t.stocks.length} by 1-month return` : ""}
                        {peers.length > 0 && <> · Peers: {peers.map((p) => p.symbol).join(", ")}</>}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
