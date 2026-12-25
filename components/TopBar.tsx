"use client";

import { openRecorder } from "@/components/Recorder";
import { Video } from "lucide-react";
import Link from "next/link";
import { BookMarked, CircleHelp, LogOut, Settings2, UserRound } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { signOut } from "@/app/actions";
import { cacheClear } from "@/lib/local-cache";
import { forgetMeSnapshot } from "@/lib/client-data";
import { MainNav } from "@/components/MainNav";
import { Avatar } from "@/components/Avatar";
import { Wordmark } from "@/components/Marks";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { useSlide } from "@/lib/motion";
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
};

export function TopBar({ exchange, onExchange, exchanges, isAdmin, viewer, demo, children, menuNote }: Props) {
  const menuRef = useRef<HTMLDetailsElement>(null);
  const exRef = useRef<HTMLDivElement>(null);
  useSlide(exRef);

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
        {/* Phones: room beside the title for a tab's own small control (the Themes guide). */}
        <span className="topbar-slot" />
        <MainNav isAdmin={isAdmin} />

        <div className="topbar-center">
          {showSwitch && exchange && onExchange && exchanges && (
            <div className="segmented" role="group" aria-label="Exchange" ref={exRef}>
              {exchanges.map((ex) => (
                <button key={ex} type="button" aria-pressed={ex === exchange} onClick={() => onExchange(ex)}>
                  {ex}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="topbar-end">
          {children}
          <details className="menu" ref={menuRef}>
            <summary aria-label="Account menu">
              <Avatar name={viewer?.name ?? viewer?.email ?? null} id={viewer?.id ?? ""} />
            </summary>
            <div className="menu-panel">
              <div className="menu-who">
                <strong>{demo ? "Demo mode" : viewer?.name ?? "Signed in"}</strong>
                {viewer?.email && <span>{viewer.email}</span>}
              </div>
              {/* When the data was updated and when the next update is due, together. The countdown shows
                  here on phones; computers keep it in the top bar. */}
              {(menuNote || children) && (
                <div className="menu-updates">
                  {menuNote && <span className="menu-note">{menuNote}</span>}
                  {children && (
                    <span className="menu-clock">
                      <span className="menu-clock-label">Next update in</span>
                      {children}
                    </span>
                  )}
                </div>
              )}
              <div className="menu-theme">
                <span className="menu-clock-label">Appearance</span>
                <ThemeSwitch />
              </div>
              {!demo && (
                <Link href="/profile" className="menu-item">
                  <UserRound size={16} strokeWidth={1.75} />
                  Your profile
                </Link>
              )}
              <Link href="/model-book" className="menu-item">
                <BookMarked size={16} strokeWidth={1.75} />
                Model Book
              </Link>
              <Link href="/help" className="menu-item">
                <CircleHelp size={16} strokeWidth={1.75} />
                Help
              </Link>
              {isAdmin && (
                <button type="button" className="menu-item" onClick={() => { if (menuRef.current) menuRef.current.open = false; openRecorder(); }}>
                  <Video size={16} strokeWidth={1.75} />
                  Record a video
                </button>
              )}
              {isAdmin && (
                <Link href="/admin" className="menu-item">
                  <Settings2 size={16} strokeWidth={1.75} />
                  Admin
                </Link>
              )}
              {!demo && (
                <form action={signOut} onSubmit={() => {
                  forgetMeSnapshot();
                  void cacheClear();
                }}>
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
