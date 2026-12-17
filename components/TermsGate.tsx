"use client";

import { useEffect, useRef, useState } from "react";
import { acceptTerms, declineTerms, type TermsAnswer } from "@/app/welcome/actions";
import { reloadIfStale } from "@/lib/stale";
import { TermsContent, type Terms } from "@/components/TermsContent";
import { useModalFocus } from "@/lib/use-modal-focus";

/**
 * The first-sign-in agreement: the whole Terms of use in a pop-up that can't be dismissed.
 * "I agree" unlocks only after scrolling to the end; "I don't agree" signs out at once.
 */
/** `stay`: shown over the page the member is on (new Terms); agreeing reloads that page. */
export function TermsGate({ terms, updated, stay = false }: { terms: Terms; updated: boolean; stay?: boolean }) {
  const body = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Focus starts on the text and Tab stays inside the pop-up.
  useModalFocus(true, panel, body);
  const [readToEnd, setReadToEnd] = useState(false);
  const [confirmedAdult, setConfirmedAdult] = useState(false);
  const [pending, setPending] = useState<"agree" | "decline" | null>(null);
  const [error, setError] = useState("");

  const check = () => {
    const el = body.current;
    if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 8) setReadToEnd(true);
  };

  // Also unlock when the end of the text comes into view, however it got there (rounding on zoomed or
  // high-density screens can leave scrollTop a few pixels short of the bottom).
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = end.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setReadToEnd(true), { root: body.current });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    check(); // a tall screen may show everything without scrolling
    document.body.style.overflow = "hidden";
    // Escape doesn't close this; the only ways out are the two buttons.
    const block = (e: KeyboardEvent) => e.key === "Escape" && e.preventDefault();
    document.addEventListener("keydown", block);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", block);
    };
  }, []);

  // What we record with the answer, captured the moment the button is pressed.
  const answer = (): TermsAnswer => ({
    version: terms.version,
    clientTime: new Date().toISOString(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? "",
    readToEnd,
    confirmedAdult,
  });

  const agree = async () => {
    setPending("agree");
    setError("");
    try {
      const result = await acceptTerms(answer());
      if (!result.ok) {
        setPending(null);
        setError(result.message);
        return;
      }
      // Over a page: reload it, now with their data. On /welcome: a full load lets the server send them on.
      if (stay) window.location.reload();
      else window.location.assign("/welcome");
    } catch (e) {
      // A page from before an update: load the new version (the member agrees again there).
      if (reloadIfStale(e)) return;
      setPending(null);
      setError("Something went wrong. Check your connection and try again.");
    }
  };

  const decline = async () => {
    setPending("decline");
    try {
      await declineTerms(answer());
    } catch {
      // Signed out either way.
      window.location.assign("/login");
    }
  };

  return (
    <div className="terms-gate" role="dialog" aria-modal="true" aria-labelledby="terms-gate-title" aria-describedby="terms-gate-hint">
      <div className="terms-gate-panel" ref={panel}>
        <div className="terms-gate-head">
          <h1 id="terms-gate-title">{updated ? "We've updated our Terms of use" : "Terms of use"}</h1>
          <p id="terms-gate-hint">
            {updated ? "Please read the new version in full. " : "Please read the full terms. "}You can agree once you reach the end.
          </p>
        </div>
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrollable text box must be focusable to scroll by keyboard */}
        <div className="terms-gate-body terms" ref={body} onScroll={check} tabIndex={0} aria-label="Terms of use text">
          <TermsContent terms={terms} withContents={false} />
          <div ref={end} aria-hidden="true" style={{ height: 1 }} />
        </div>
        <div className="terms-gate-actions">
          {error && (
            <p className="form-msg error" role="alert">
              {error}
            </p>
          )}
          <label className="terms-gate-confirm">
            <input type="checkbox" checked={confirmedAdult} onChange={(e) => setConfirmedAdult(e.target.checked)} disabled={pending !== null} />
            <span>
              I&apos;m 18 or older and I&apos;ve read the{" "}
              <a href="/privacy" target="_blank" rel="noopener">
                Privacy notice
              </a>
            </span>
          </label>
          <button type="button" className="button" onClick={decline} disabled={pending !== null}>
            {pending === "decline" ? "Signing out…" : "I don't agree"}
          </button>
          <button type="button" className="button primary" onClick={agree} disabled={!readToEnd || !confirmedAdult || pending !== null}>
            {pending === "agree" ? "Saving…" : !readToEnd ? "Scroll to the end to agree" : !confirmedAdult ? "Tick the box to agree" : "I agree"}
          </button>
        </div>
      </div>
    </div>
  );
}
