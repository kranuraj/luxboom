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
      <button type="button" className="install-close" aria-label="Close" onClick={close}>
        <X size={16} strokeWidth={2} aria-hidden="true" />
      </button>
      <div className="install-head">
        <PhoneArt />
        <div>
          <h2 id="install-title">Get the LuxBoom app</h2>
          <p>Open it from your home screen, full screen, like any other app.</p>
        </div>
      </div>

      <div className={ios ? "install-os" : "install-os mine"}>
        <AndroidLogo />
        <div>
          <h3>Android</h3>
          <p className="install-steps">
            Open the screener in <strong>Chrome</strong> › <strong>⋮</strong> menu › <strong>Install</strong> (or <strong>Create shortcut</strong>)
          </p>
          {offer && (
            <button type="button" className="install-go" onClick={install}>
              Add to home screen
            </button>
          )}
        </div>
      </div>

      <hr className="install-divider" />

      <div className={ios ? "install-os mine" : "install-os"}>
        <AppleLogo />
        <div>
          <h3>iPhone</h3>
          <p className="install-steps">
            Open the screener in <strong>Safari</strong> › <strong>☰</strong> menu next to the address bar ›{" "}
            <Share size={13} strokeWidth={2} aria-label="Share" /> <strong>Share</strong> › <strong>Add to Home Screen</strong>
          </p>
        </div>
      </div>
    </aside>
  );
}

/** Small Android robot head. */
function AndroidLogo() {
  return (
    <svg className="install-os-logo" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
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
    <svg className="install-os-logo" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        fill="#fff"
        d="M16.4 12.6c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.8-3.5.8-.7 0-1.8-.8-3-.8-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.4 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3 .7c1.3 0 2.1-1.1 2.8-2.3.9-1.3 1.3-2.6 1.3-2.6s-2.5-1-2.5-3.7ZM14.2 5.8c.6-.8 1.1-1.9 1-3-.9 0-2.1.6-2.7 1.4-.6.7-1.1 1.8-1 2.9 1 .1 2.1-.5 2.7-1.3Z"
      />
    </svg>
  );
}

/** A phone with a home screen of app tiles, the LuxBoom one lifted out with a "+" badge. */
function PhoneArt() {
  const tiles = [
    [12, 16], [27, 16], [42, 16],
    [12, 31], [42, 31],
    [12, 46], [27, 46], [42, 46],
  ];
  return (
    <svg className="install-art" viewBox="0 0 72 88" width="72" height="88" aria-hidden="true">
      <defs>
        <linearGradient id="install-glow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#eef7ef" />
          <stop offset="1" stopColor="#f4ecf8" />
        </linearGradient>
      </defs>
      <rect x="4" y="2" width="56" height="84" rx="12" fill="url(#install-glow)" stroke="#fff" strokeWidth="2.5" />
      <rect x="24" y="6" width="16" height="4" rx="2" fill="#0d0f12" />
      {tiles.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="10" height="10" rx="3" fill="#d9dde3" />
      ))}
      <rect x="22" y="72" width="20" height="3" rx="1.5" fill="#0d0f12" opacity="0.5" />
      {/* The LuxBoom tile, larger and lifted. */}
      <g transform="translate(24 27)">
        <rect x="-2" y="-2" width="20" height="20" rx="6" fill="#fff" stroke="#e3e6ea" />
        <circle cx="8" cy="8" r="7" fill="#227728" />
        <path d="M8 3.6 12.4 8 8 12.4 3.6 8Z" fill="#fff" />
        <path d="M8 4.7 11.3 8 8 11.3 4.7 8Z" fill="#9C27B0" />
      </g>
      <circle cx="58" cy="24" r="9" fill="#fff" />
      <path d="M58 20v8M54 24h8" stroke="#0d0f12" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
