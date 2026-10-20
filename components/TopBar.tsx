"use client";

import Link from "next/link";
import { LogOut, RefreshCw, Settings2 } from "lucide-react";
import type { ReactNode } from "react";
import { signOut } from "@/app/actions";
import { Avatar } from "@/components/Avatar";
import { Wordmark } from "@/components/Marks";
import type { Exchange, Viewer } from "@/lib/types";

type Props = {
  exchange?: Exchange;
  onExchange?: (ex: Exchange) => void;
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

export function TopBar({ exchange, onExchange, isAdmin, viewer, demo, children, menuNote, onReload, reloading }: Props) {
  return (
    <header className="topbar">
      <div className="wrap topbar-inner">
        <Link href="/" className="wordmark" aria-label="LuxBoom home">
          <Wordmark />
        </Link>

        <div className="topbar-center">
          {exchange && onExchange && (
            <div className="segmented" role="group" aria-label="Exchange">
              {(["NSE", "BSE"] as const).map((ex) => (
                <button key={ex} type="button" aria-pressed={ex === exchange} onClick={() => onExchange(ex)}>
                  {ex}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="topbar-end">
          {children}
          <details className="menu">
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
                <button type="button" className="menu-item" onClick={onReload} disabled={reloading}>
                  <RefreshCw size={16} strokeWidth={1.75} className={reloading ? "spin" : undefined} />
                  {reloading ? "Reloading…" : "Reload data"}
                </button>
              )}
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
