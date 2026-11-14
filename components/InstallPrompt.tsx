"use client";

import { Share, X } from "lucide-react";
import { useEffect, useState } from "react";

// The browser's own install offer (Chrome / Edge / Samsung Internet on Android).
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

// Android browsers offer the install once, early in the page's life: catch it as soon as this code
// loads, before the card mounts, so the one-tap button is ready.
let earlyOffer: InstallEvent | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    earlyOffer = e as InstallEvent;
  });
}

type Memory = { visits: number; lastShown: number; dismissed: number; installed: boolean };

const KEY = "lb_install";
const SESSION_KEY = "lb_install_session";
/** First visit, then every 3rd visit after it was last shown; never again after 5 closes. */
const EVERY = 3;
const MAX_CLOSES = 5;

function read(): Memory {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Memory> | null;
    return { visits: m?.visits ?? 0, lastShown: m?.lastShown ?? 0, dismissed: m?.dismissed ?? 0, installed: Boolean(m?.installed) };
  } catch {
    return { visits: 0, lastShown: 0, dismissed: 0, installed: false };
  }
}

function write(m: Memory) {
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    // Private mode: the card just follows its defaults.
  }
}

function standalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/**
 * Phones only: a small card inviting members to add LuxBoom to their home screen. Hidden once the
 * app is installed or opened from the home screen; otherwise shown on the first visit and then every
 * few visits, and it can always be closed.
 */
export function InstallPrompt({ demo = false }: { demo?: boolean }) {
  const [show, setShow] = useState(false);
  const [offer, setOffer] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const memory = read();
    if (standalone()) {
      if (!memory.installed) write({ ...memory, installed: true });
      return;
    }
    const phone = window.matchMedia("(max-width: 759px)").matches;
    const forced = new URLSearchParams(window.location.search).get("install") === "1";
    // The demo (and its tests) only shows the card when asked with ?install=1.
    if ((!phone && !forced) || (demo && !forced)) return;

    // A visit is a browser session (a fresh open of the site), not every page load.
    let m = memory;
    try {
      if (!sessionStorage.getItem(SESSION_KEY)) {
        sessionStorage.setItem(SESSION_KEY, "1");
        m = { ...m, visits: m.visits + 1 };
        write(m);
      }
    } catch {
      // No storage: treat every load as a first visit.
      m = { ...m, visits: 1 };
    }

    const ua = navigator.userAgent;
    setIos(/iPhone|iPad|iPod/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua));

    if (earlyOffer) setOffer(earlyOffer);
    const onOffer = (e: Event) => {
      e.preventDefault();
      setOffer(e as InstallEvent);
    };
    const onInstalled = () => {
      write({ ...read(), installed: true });
      setShow(false);
    };
    window.addEventListener("beforeinstallprompt", onOffer);
    window.addEventListener("appinstalled", onInstalled);

    const due = forced || (!m.installed && m.dismissed < MAX_CLOSES && (m.lastShown === 0 || m.visits - m.lastShown >= EVERY));
    // A moment after the page settles, so it doesn't land on top of the first paint.
    const timer = due
      ? window.setTimeout(() => {
          setShow(true);
          write({ ...read(), lastShown: m.visits });
        }, 2500)
      : 0;

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onOffer);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [demo]);

  if (!show) return null;

  const close = () => {
    const m = read();
    write({ ...m, dismissed: m.dismissed + 1 });
    setShow(false);
  };

  const install = async () => {
    if (!offer) return;
    await offer.prompt();
    const { outcome } = await offer.userChoice;
    if (outcome === "accepted") {
      write({ ...read(), installed: true });
      setShow(false);
    }
    earlyOffer = null;
    setOffer(null);
  };

  return (
    <aside className="install-card" role="dialog" aria-labelledby="install-title">
      <header className="install-head">
        <span className="install-tile app" aria-hidden="true">
          <AppMark />
        </span>
        <div className="install-titles">
          <h2 id="install-title">Get the LuxBoom app</h2>
          <p>Full screen, one tap from your home screen.</p>
        </div>
        <button type="button" className="install-close" aria-label="Close" onClick={close}>
          <X size={15} strokeWidth={2.25} aria-hidden="true" />
        </button>
      </header>

      <section className={ios ? "install-os" : "install-os mine"} aria-label="Android">
        <span className="install-tile" aria-hidden="true">
          <AndroidLogo />
        </span>
        <div className="install-os-body">
          <h3>Android</h3>
          <ol className="install-path">
            <li><span>Chrome</span></li>
            <li><span>⋮ Menu</span></li>
            <li><span>Install</span></li>
          </ol>
          {offer && (
            <button type="button" className="install-go" onClick={install}>
              Add to home screen
            </button>
          )}
        </div>
      </section>

      <section className={ios ? "install-os mine" : "install-os"} aria-label="iPhone">
        <span className="install-tile" aria-hidden="true">
          <AppleLogo />
        </span>
        <div className="install-os-body">
          <h3>iPhone</h3>
          <ol className="install-path">
            <li><span>Safari</span></li>
            <li><span>☰ Menu</span></li>
            <li>
              <span>
                <Share size={12} strokeWidth={2.25} aria-hidden="true" /> Share
              </span>
            </li>
            <li><span>Add to Home Screen</span></li>
          </ol>
        </div>
      </section>
    </aside>
  );
}

/** The LuxBoom logo for the card's app tile. */
function AppMark() {
  return (
    <svg viewBox="0 0 64 64" width="26" height="26" aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#227728" />
      <path d="M32 13 51 32 32 51 13 32Z" fill="#fff" />
      <path d="M32 17 47 32 32 47 17 32Z" fill="#9C27B0" />
    </svg>
  );
}

/** Small Android robot head. */
function AndroidLogo() {
  return (
    <svg className="install-os-logo" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path fill="#3ddc84" d="M5 15.5a7 7 0 0 1 14 0V17H5v-1.5Z" />
      <path d="m7.4 8.6-1.6-2.4M16.6 8.6l1.6-2.4" stroke="#3ddc84" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="9.3" cy="13" r="1" fill="#0d0f12" />
      <circle cx="14.7" cy="13" r="1" fill="#0d0f12" />
    </svg>
  );
}

/** Small Apple mark. */
function AppleLogo() {
  return (
    <svg className="install-os-logo" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="#fff"
        d="M16.4 12.6c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.8-3.5.8-.7 0-1.8-.8-3-.8-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.4 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3 .7c1.3 0 2.1-1.1 2.8-2.3.9-1.3 1.3-2.6 1.3-2.6s-2.5-1-2.5-3.7ZM14.2 5.8c.6-.8 1.1-1.9 1-3-.9 0-2.1.6-2.7 1.4-.6.7-1.1 1.8-1 2.9 1 .1 2.1-.5 2.7-1.3Z"
      />
    </svg>
  );
}

