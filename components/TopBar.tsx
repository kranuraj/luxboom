"use client";

import Link from "next/link";
import { CircleHelp, LogOut, RefreshCw, Search, Settings2, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { signOut } from "@/app/actions";
import { Avatar } from "@/components/Avatar";
import { Wordmark } from "@/components/Marks";
import type { Exchange, Viewer } from "@/lib/types";

type Props = {
  exchange?: Exchange;
  onExchange?: (ex: Exchange) => void;
  /** The exchanges the admin has switched on; the switch waits until these are known. */
  exchanges?: Exchange[];
  isAdmin: boolean;
  viewer: Viewer | null;
  demo: boolean;
  /** Extra controls shown before the account menu (the update clock on the screener). */
  children?: ReactNode;
  /** A line about data freshness, repeated in the menu for small screens. */
  menuNote?: string;
  /** Admin-only: reload the screener data now. */
  onReload?: () => void;
  reloading?: boolean;
};

export function TopBar({ exchange, onExchange, exchanges, isAdmin, viewer, demo, children, menuNote, onReload, reloading }: Props) {
  const menuRef = useRef<HTMLDetailsElement>(null);
  const [searching, setSearching] = useState(false);

  // Phones: the search box hides until the search icon opens it. Closing clears it, so nothing
  // stays filtered out of sight.
  const toggleSearch = () => {
    const root = document.documentElement;
    const input = document.querySelector<HTMLInputElement>(".filters .search input");
    if (!searching) {
      root.classList.add("search-open");
      setSearching(true);
      window.scrollTo({ top: 0 });
      requestAnimationFrame(() => input?.focus());
    } else {
      root.classList.remove("search-open");
      setSearching(false);
      if (input?.value) {
        // React reads the value through its own setter; set it the same way, then announce the change.
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
  };
  useEffect(() => () => document.documentElement.classList.remove("search-open"), []);

  // Close the account menu on a tap or click anywhere outside it, or with Escape.
  useEffect(() => {
    const close = (e: Event) => {
      const menu = menuRef.current;
      if (!menu?.open) return;
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") return;
        menu.open = false;
        // Focus would otherwise stay on a now-hidden menu item.
        menu.querySelector("summary")?.focus();
      } else if (!menu.contains(e.target as Node)) {
        menu.open = false;
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  // The NSE / BSE switch only appears when the admin has more than one exchange switched on.
  const showSwitch = Boolean(exchange && onExchange && exchanges && exchanges.length > 1);

  return (
    <header className={showSwitch ? "topbar" : "topbar solo"}>
      <div className="wrap topbar-inner">
        <Link href="/" className="wordmark" aria-label="LuxBoom home">
          <Wordmark />
        </Link>

        <div className="topbar-center">
          {showSwitch && exchange && onExchange && exchanges && (
            <div className="segmented" role="group" aria-label="Exchange">
              {exchanges.map((ex) => (
                <button key={ex} type="button" aria-pressed={ex === exchange} onClick={() => onExchange(ex)}>
                  {ex}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="topbar-end">
          <button
            type="button"
            className="icon-button topbar-search"
            aria-label={searching ? "Close search" : "Search stocks"}
            aria-expanded={searching}
            onClick={toggleSearch}
          >
            {searching ? <X size={20} strokeWidth={1.9} aria-hidden="true" /> : <Search size={20} strokeWidth={1.9} aria-hidden="true" />}
          </button>
          {children}
          <details className="menu" ref={menuRef}>
            <summary aria-label="Account menu">
              <Avatar name={viewer?.name ?? viewer?.email ?? null} id={viewer?.id ?? "guest"} />
            </summary>
            <div className="menu-panel">
              <div className="menu-who">
                <strong>{demo ? "Demo mode" : viewer?.name ?? "Signed in"}</strong>
                {viewer?.email && <span>{viewer.email}</span>}
                {menuNote && <span className="menu-note">{menuNote}</span>}
              </div>
              {isAdmin && onReload && (
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    onReload();
                    if (menuRef.current) menuRef.current.open = false;
                  }}
                  disabled={reloading}
                >
                  <RefreshCw size={16} strokeWidth={1.75} className={reloading ? "spin" : undefined} />
                  {reloading ? "Reloading…" : "Reload data"}
                </button>
              )}
              {!demo && (
                <Link href="/profile" className="menu-item">
                  <UserRound size={16} strokeWidth={1.75} />
                  Your profile
                </Link>
              )}
              <Link href="/help" className="menu-item">
                <CircleHelp size={16} strokeWidth={1.75} />
                Help
              </Link>
              {isAdmin && (
                <Link href="/admin" className="menu-item">
                  <Settings2 size={16} strokeWidth={1.75} />
                  Admin
                </Link>
              )}
              {!demo && (
                <form action={signOut}>
                  <button type="submit" className="menu-item">
                    <LogOut size={16} strokeWidth={1.75} />
                    Sign out
                  </button>
                </form>
              )}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
