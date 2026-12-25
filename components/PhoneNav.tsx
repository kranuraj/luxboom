"use client";

import Link from "next/link";
import { BACK_KEY } from "@/components/ChartPicker";
import { Bookmark, BookMarked, CircleHelp, LayoutGrid, LogOut, Menu, Settings2, UserRound, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/app/actions";
import { backToPage } from "@/lib/back";
import { playIcon } from "@/lib/motion";
import { cacheClear } from "@/lib/local-cache";
import { forgetMeSnapshot } from "@/lib/client-data";
import { SiteFooter } from "@/components/SiteFooter";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { openRecorder } from "@/components/Recorder";
import { Video } from "lucide-react";

/** The phone's sections (bottom bar). "setups" is Stocks: the five lists, switched at the top. */
export type PhoneSection = "today" | "setups" | "chart" | "themes" | "menu";

/** Today: a pulse line. */
export function TodayIcon({ size = 24, strokeWidth = 1.8 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 12.5h4l3-8.5 5 16 3-7.5h4" pathLength={1} />
    </svg>
  );
}

/** Stocks: a stack of trays (the lists). */
export function SetupsIcon({ size = 24, strokeWidth = 1.8 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.5 3.5h7M6.5 6.5h11" />
      <path d="M4.5 9.5h15l-1.2 9.1a2 2 0 0 1-2 1.9H7.7a2 2 0 0 1-2-1.9z" />
    </svg>
  );
}

/** Chart: a rounded square with a zigzag line, as in TradingView's app (outline). */
export function ChartIcon({ size = 24, strokeWidth = 1.8 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <path d="M7 13.5l3-3 3.5 3.5L17 10.5" pathLength={1} />
    </svg>
  );
}

const NONE: PhoneSection[] = [];

/** Load a page ahead in full, not just its outline. */
const FULL = { kind: "full" } as Parameters<ReturnType<typeof useRouter>["prefetch"]>[1];

/** The section a list address belongs to. */
function sectionOf(url: string): PhoneSection {
  const q = new URLSearchParams(url.split("?")[1] ?? "");
  const tab = q.get("tab");
  if (q.get("menu") || tab === "watch") return "menu";
  return !tab ? "today" : tab === "themes" ? "themes" : "setups";
}

/**
 * From a chart opened off a list in this same page: going back to that list steps back in history, so
 * the phone's Back button doesn't walk through every chart opened on the way.
 */
function backInstead(e: React.MouseEvent, id: PhoneSection) {
  try {
    const from = window.sessionStorage.getItem(BACK_KEY);
    const first = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.name ?? "";
    if (!from || first.includes("/chart/") || sectionOf(from) !== id || window.history.length < 2) return;
    window.sessionStorage.removeItem(BACK_KEY);
    e.preventDefault();
    backToPage();
  } catch {
    // the link opens the list as usual
  }
}

/**
 * Phones: the app's bottom bar, the open section's icon in a soft pill. Each item
 * is a button (`on`) or a link (`href`, from pages that aren't the screener, such as the chart).
 */
export function PhoneNav({
  section,
  showThemes,
  on,
  hrefs,
  leaving = NONE,
  again,
}: {
  section: PhoneSection | null;
  /** Members see Themes when the admin shows it to them. */
  showThemes: boolean;
  /** On the screener: what each item does. */
  on?: Partial<Record<PhoneSection, () => void>>;
  /** Elsewhere: where each item goes. */
  hrefs?: Partial<Record<PhoneSection, string>>;
  /** `on` items that open another page: they act on the finished tap, with the wait shown. */
  leaving?: PhoneSection[];
  /** The open section's item tapped again, where there is nothing to scroll (the chart goes to its latest candle). */
  again?: () => void;
}) {
  const router = useRouter();
  // Another page takes a moment to arrive: the tapped item lights up as the finger lands, and once the tap
  // is made a plain loading screen covers the old page. This bar goes away with the old page.
  const [tapped, setTapped] = useState<PhoneSection | null>(null);
  const [going, setGoing] = useState(false);
  const undo = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(undo.current), []);
  const settle = () => {
    setTapped(null);
    setGoing(false);
  };
  // `url`: the list pages are light, so they start loading here. Never a chart: it would be built twice,
  // and count twice towards the hourly limit.
  const press = (id: PhoneSection, url?: string) => {
    if (going) return;
    setTapped(id);
    if (url) router.prefetch(url, FULL);
    clearTimeout(undo.current);
    undo.current = setTimeout(settle, 700); // the finger slid off: no tap followed
  };
  /** As in any app: the open section's item, tapped again, goes to the top. True when that was the tap's work. */
  const toTop = (id: PhoneSection) => {
    if (section !== id) return false;
    const menu = document.querySelector<HTMLElement>(".pmenu");
    const box = menu ?? document.scrollingElement;
    if (!menu && again) again();
    else if (box && box.scrollTop > 4) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // From far down a long list: the last stretch only, so it is quick.
      if (box.scrollTop > window.innerHeight * 3) box.scrollTop = window.innerHeight * 3;
      box.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
    } else return Boolean(menu);
    return true;
  };
  const leave = (id: PhoneSection) => {
    setTapped(id);
    setGoing(true);
    clearTimeout(undo.current);
    undo.current = setTimeout(settle, 8000); // no connection: back to the page as it was
  };
  // The list this page would go back to is ready before it is asked for (a light page, without data).
  const ahead = hrefs?.setups;
  useEffect(() => {
    if (!ahead || !window.matchMedia("(max-width: 759px)").matches) return;
    const t = setTimeout(() => router.prefetch(ahead, FULL), 2500);
    return () => clearTimeout(t);
  }, [ahead, router]);
  const items: { id: PhoneSection; label: string; icon: (active: boolean) => React.ReactNode }[] = [
    { id: "today", label: "Today", icon: (a) => <TodayIcon strokeWidth={a ? 2.2 : 1.8} /> },
    { id: "setups", label: "Stocks", icon: (a) => <SetupsIcon strokeWidth={a ? 2.2 : 1.8} /> },
    { id: "chart", label: "Chart", icon: (a) => <ChartIcon strokeWidth={a ? 2.2 : 1.8} /> },
    ...(showThemes ? [{ id: "themes" as const, label: "Themes", icon: (a: boolean) => <LayoutGrid size={23} strokeWidth={a ? 2.2 : 1.8} aria-hidden="true" /> }] : []),
    { id: "menu", label: "Menu", icon: (a) => <Menu size={23} strokeWidth={a ? 2.2 : 1.8} aria-hidden="true" /> },
  ];
  return (
    <>
    {going && (
      <div className="pnav-wait" role="status">
        <span className="sr-only">Loading</span>
      </div>
    )}
    <nav className="pnav" aria-label="Sections">
      {items.map(({ id, label, icon }) => {
        const active = (tapped ?? section) === id;
        const href = hrefs?.[id];
        const play = (e: React.SyntheticEvent) => {
          if (!active) playIcon(e.currentTarget.querySelector("svg"), id);
        };
        const common = { className: "pnav-item", "aria-label": label, title: label, "aria-current": active ? ("page" as const) : undefined };
        return href ? (
          <Link
            key={id}
            href={href}
            prefetch={false}
            {...common}
            onPointerDown={(e) => {
              if (e.pointerType === "mouse") return;
              if (!going) play(e);
              press(id, href);
            }}
            onPointerCancel={settle}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              if (going) return e.preventDefault();
              if (toTop(id)) {
                clearTimeout(undo.current);
                setTapped(null);
                return e.preventDefault();
              }
              play(e);
              leave(id);
              backInstead(e, id);
            }}
          >
            {icon(active)}
            <span className="pnav-label">{label}</span>
          </Link>
        ) : (
          <button
            key={id}
            type="button"
            {...common}
            // Touch: switch the moment the finger lands, as app tab bars do; the click is then a no-op.
            onPointerDown={(e) => {
              if (e.pointerType === "mouse" || section === id) return;
              if (!going) play(e);
              if (leaving.includes(id)) press(id);
              else on?.[id]?.();
            }}
            onPointerCancel={leaving.includes(id) ? settle : undefined}
            onClick={(e) => {
              if (going || toTop(id)) return;
              play(e);
              if (leaving.includes(id)) leave(id);
              on?.[id]?.();
            }}
          >
            {icon(active)}
            <span className="pnav-label">{label}</span>
          </button>
        );
      })}
    </nav>
    </>
  );
}

/** Phones: the Menu section, a page over the screener with everything that isn't a bottom-bar item. */
export function PhoneMenu({
  open,
  onClose,
  isAdmin,
  demo,
  onWatch,
  top,
}: {
  open: boolean;
  onClose: () => void;
  isAdmin: boolean;
  demo: boolean;
  onWatch: () => void;
  top?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="pmenu" role="dialog" aria-modal="true" aria-label="Menu">
      <div className="pmenu-head">
        <h2>Menu</h2>
        <button type="button" className="pmenu-close" aria-label="Close menu" onClick={onClose}>
          <X size={20} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      {top}
      <section className="pmenu-sec" aria-labelledby="pmenu-go">
        <h3 id="pmenu-go">Go to</h3>
        <div className="pmenu-tiles">
          <button type="button" className="pmenu-tile" onClick={onWatch}>
            <Bookmark size={22} strokeWidth={1.8} aria-hidden="true" />
            Watch list
          </button>
          <Link href="/model-book" className="pmenu-tile">
            <BookMarked size={22} strokeWidth={1.8} aria-hidden="true" />
            Model Book
          </Link>
          {!demo && (
            <Link href="/profile" className="pmenu-tile">
              <UserRound size={22} strokeWidth={1.8} aria-hidden="true" />
              Your profile
            </Link>
          )}
          <Link href="/help" className="pmenu-tile">
            <CircleHelp size={22} strokeWidth={1.8} aria-hidden="true" />
            Help
          </Link>
          {isAdmin && (
            <Link href="/admin" className="pmenu-tile">
              <Settings2 size={22} strokeWidth={1.8} aria-hidden="true" />
              Admin
            </Link>
          )}
          {isAdmin && (
            <button
              type="button"
              className="pmenu-tile"
              onClick={() => {
                onClose();
                openRecorder();
              }}
            >
              <Video size={22} strokeWidth={1.8} aria-hidden="true" />
              Record a video
            </button>
          )}
        </div>
      </section>
      <section className="pmenu-sec" aria-labelledby="pmenu-look">
        <h3 id="pmenu-look">Appearance</h3>
        <div className="pmenu-row">
          <span>Mode</span>
          <ThemeSwitch noSystem />
        </div>
      </section>
      {!demo && (
        <section className="pmenu-sec">
          <form
            action={signOut}
            onSubmit={() => {
              forgetMeSnapshot();
              void cacheClear();
            }}
          >
            <button type="submit" className="pmenu-signout">
              <LogOut size={20} strokeWidth={1.8} aria-hidden="true" />
              Sign out
            </button>
          </form>
        </section>
      )}
      <SiteFooter className="pmenu-foot" />
    </div>
  );
}
