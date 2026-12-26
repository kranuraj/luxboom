"use client";

import "./today.css"; // the page and card colours
import "./phone-menu.css";
import { BookMarked, ChevronRight, CircleHelp, FileText, LogOut, Moon, Settings2, ShieldCheck, Star, Video, X } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect } from "react";
import { signOut } from "@/app/actions";
import { LogoMark } from "@/components/Marks";
import { openRecorder } from "@/components/Recorder";
import { StockLogo } from "@/components/StockLogo";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { forgetMeSnapshot } from "@/lib/client-data";
import { cacheClear } from "@/lib/local-cache";
import { DISCLAIMER } from "@/lib/terms";
import { activeList, totalItems, useWatchlists } from "@/lib/watchlist";
import type { Viewer } from "@/lib/types";

/** What the Menu says about the prices: when they came, and the countdown to the next ones. */
export type MenuTimes = { updated: string; note: string | null; live: string | null; clock: ReactNode };

type Props = {
  onClose: () => void;
  isAdmin: boolean;
  demo: boolean;
  viewer: Viewer | null;
  times: MenuTimes | null;
  onWatch: () => void;
};

const ICON = { size: 18, strokeWidth: 1.9, "aria-hidden": true } as const;

/** Phones: the Menu section, a page over the screener with everything that isn't a bottom-bar item. */
export function PhoneMenu({ open, ...props }: Props & { open: boolean }) {
  return open ? <MenuPage {...props} /> : null;
}

function MenuPage({ onClose, isAdmin, demo, viewer, times, onWatch }: Props) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  const watch = useWatchlists(demo);
  const stars = totalItems(watch);
  const faces = activeList(watch)?.items.slice(0, 4) ?? [];
  return (
    <div className="pmenu" role="dialog" aria-modal="true" aria-label="Menu">
      <div className="pmenu-head">
        <h2>Menu</h2>
        <button type="button" className="pmenu-close" aria-label="Close menu" onClick={onClose}>
          <X size={19} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>

      <Account viewer={viewer} isAdmin={isAdmin} demo={demo} />

      {times && (
        <dl className="pmenu-card pmenu-times">
          <div>
            <dt>Last update</dt>
            <dd>{times.updated}</dd>
            {times.note && <dd className="pmenu-small">{times.note}</dd>}
            {times.live && <dd className="pmenu-small">{times.live}</dd>}
          </div>
          <div>
            <dt>Next update in</dt>
            <dd>{times.clock}</dd>
          </div>
        </dl>
      )}

      <div className="pmenu-tiles">
        <button type="button" className="pmenu-card pmenu-tile" onClick={onWatch}>
          <span className="pmenu-art">
            {faces.length ? (
              <span className="pmenu-faces" aria-hidden="true">
                {faces.map((i) => (
                  <StockLogo key={`${i.exchange}:${i.symbol}`} symbol={i.symbol} size={32} />
                ))}
              </span>
            ) : (
              <Star size={30} strokeWidth={1.6} aria-hidden="true" />
            )}
          </span>
          <span className="pmenu-name">Watch list</span>
          <span className="pmenu-small">{stars ? `${stars} ${stars === 1 ? "stock" : "stocks"}` : "Stocks you star"}</span>
        </button>
        <Link href="/model-book" className="pmenu-card pmenu-tile">
          <span className="pmenu-art">
            <BookMarked size={30} strokeWidth={1.6} aria-hidden="true" />
          </span>
          <span className="pmenu-name">Model Book</span>
          <span className="pmenu-small">Charts you save</span>
        </Link>
      </div>

      {isAdmin && (
        <div className="pmenu-card pmenu-list">
          <Row href="/admin" icon={<Settings2 {...ICON} />} label="Admin" />
          <button
            type="button"
            className="pmenu-row"
            onClick={() => {
              onClose();
              openRecorder();
            }}
          >
            <span className="pmenu-icon"><Video {...ICON} /></span>
            <span className="pmenu-label">Record a video</span>
            <ChevronRight className="pmenu-go" size={17} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="pmenu-card pmenu-list">
        <div className="pmenu-row">
          <span className="pmenu-icon"><Moon {...ICON} /></span>
          <span className="pmenu-label">Appearance</span>
          <ThemeSwitch noSystem />
        </div>
        <Row href="/help" icon={<CircleHelp {...ICON} />} label="Help" />
        <Row href="/terms" icon={<FileText {...ICON} />} label="Terms of use" />
        <Row href="/privacy" icon={<ShieldCheck {...ICON} />} label="Privacy" />
      </div>

      {!demo && (
        <form
          className="pmenu-card pmenu-list"
          action={signOut}
          onSubmit={() => {
            forgetMeSnapshot();
            void cacheClear();
          }}
        >
          <button type="submit" className="pmenu-row pmenu-signout">
            <span className="pmenu-icon"><LogOut {...ICON} /></span>
            <span className="pmenu-label">Sign out</span>
          </button>
        </form>
      )}

      <footer className="pmenu-end">
        <p>{DISCLAIMER}</p>
        <p>© 2026 LuxBoom</p>
      </footer>
    </div>
  );
}

function Row({ href, icon, label }: { href: string; icon: ReactNode; label: string }) {
  return (
    <Link href={href} className="pmenu-row">
      <span className="pmenu-icon">{icon}</span>
      <span className="pmenu-label">{label}</span>
      <ChevronRight className="pmenu-go" size={17} strokeWidth={2.2} aria-hidden="true" />
    </Link>
  );
}

/** Up to two letters for the circle: first and last name. */
const initials = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return [words[0], words.length > 1 ? words[words.length - 1] : ""].map((w) => [...(w ?? "")][0] ?? "").join("").toUpperCase();
};

/** Who is signed in, one short row as at the top of an iPhone's Settings. It opens their profile. */
function Account({ viewer, isAdmin, demo }: { viewer: Viewer | null; isAdmin: boolean; demo: boolean }) {
  const name = demo ? "Demo mode" : (viewer?.name ?? "Signed in");
  const inside = (
    <>
      <span className="pmenu-face" aria-hidden="true">
        {demo || !viewer?.name ? <LogoMark size={26} /> : initials(viewer.name)}
      </span>
      <span className="pmenu-who">
        <strong>{name}</strong>
        <span className="pmenu-small">{demo ? "Sample data" : (viewer?.email ?? "Your profile")}</span>
      </span>
      {isAdmin && !demo && <span className="pmenu-small pmenu-kind">Admin</span>}
      {!demo && <ChevronRight className="pmenu-go" size={17} strokeWidth={2.2} aria-hidden="true" />}
    </>
  );
  if (demo) return <div className="pmenu-card pmenu-me">{inside}</div>;
  return (
    <Link href="/profile" className="pmenu-card pmenu-me" aria-label={`Your profile, ${name}`}>
      {inside}
    </Link>
  );
}
