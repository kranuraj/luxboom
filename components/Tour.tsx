"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Set once the tour has been finished or closed on this device. */
const SEEN_KEY = "lb-tour-seen";

const STEPS: { title: string; text: string }[] = [
  { title: "Welcome to LuxBoom", text: "A quick look around: 9 short steps. You can close it any time and run it again from Your profile." },
  { title: "Today", text: "The page you start on: how healthy the market is, what is new, the strongest themes, your watch list and the best setups. Tap anything to open it in full." },
  { title: "Stocks", text: "Five lists on one page. Green Dot and Breakout hold the day's signals, Retest the pullbacks, Strength the stocks beating the market, and Scans the ready-made scans." },
  { title: "Exchange and timeframe", text: "Switch between NSE and BSE at the top, and between daily and weekly signals above the list." },
  { title: "Filters and sorting", text: "Filters narrows the list, Columns chooses what it shows; tap a column heading to sort by it. The grid view shows a small chart for each stock." },
  { title: "Charts", text: "Tap any stock name to open its chart. Your drawings and chart settings are private to you; press ••• and then Save to keep a new setup." },
  { title: "Watch list", text: "Add stocks to your watch list to keep an eye on them. It is on Today (on phones, also in the menu)." },
  { title: "Alerts", text: "On a chart, use the bell to set price alerts. You get a pop-up, and a notification if you allow them." },
  { title: "Help and settings", text: "Help, in the account menu, explains every column. Your profile holds light or dark mode, chart choice, password and this tour." },
];

/** True when the address asks for the tour (Your profile → Take the tour); the flag is then removed. */
function askedInUrl(): boolean {
  const params = new URLSearchParams(window.location.search);
  if (params.get("tour") !== "1") return false;
  params.delete("tour");
  const qs = params.toString();
  window.history.replaceState(null, "", qs ? `/?${qs}` : "/");
  return true;
}

/** The first-visit tour: a pop-up over the screener, once per device, or again on request. */
export function Tour() {
  const [step, setStep] = useState<number | null>(null);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let seen = true;
    try {
      seen = localStorage.getItem(SEEN_KEY) === "1";
    } catch {}
    // Automated browsers (the end-to-end tests) skip the first-visit pop-up; ?tour=1 still opens it.
    if (askedInUrl() || (!seen && !navigator.webdriver)) setStep(0);
  }, []);

  const close = () => {
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {}
    setStep(null);
  };

  useEffect(() => {
    if (step === null) return;
    card.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") setStep((s) => (s === null ? s : Math.min(s + 1, STEPS.length - 1)));
      else if (e.key === "ArrowLeft") setStep((s) => (s === null ? s : Math.max(s - 1, 0)));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  if (step === null) return null;
  const last = step === STEPS.length - 1;
  const s = STEPS[step];
  return (
    <div className="an-backdrop">
      <div ref={card} tabIndex={-1} className="an-card tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title">
        <button type="button" className="an-x" aria-label="Close the tour" onClick={close}>
          <X size={18} strokeWidth={2} aria-hidden="true" />
        </button>
        <p className="tour-count">
          {step + 1} of {STEPS.length}
        </p>
        <h2 id="tour-title">{s.title}</h2>
        <p>{s.text}</p>
        <div className="tour-dots" aria-hidden="true">
          {STEPS.map((_, i) => (
            <span key={i} className={i === step ? "on" : undefined} />
          ))}
        </div>
        <div className="tour-buttons">
          {step > 0 ? (
            <button type="button" className="button" onClick={() => setStep(step - 1)}>
              Back
            </button>
          ) : (
            <button type="button" className="button" onClick={close}>
              Skip
            </button>
          )}
          <button type="button" className="button primary" onClick={() => (last ? close() : setStep(step + 1))}>
            {last ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
