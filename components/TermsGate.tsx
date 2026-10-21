"use client";

import { useEffect, useRef, useState } from "react";
import { acceptTerms, declineTerms, finishSetup, type TermsAnswer } from "@/app/welcome/actions";
import { TermsContent, type Terms } from "@/components/TermsContent";

/**
 * The first-sign-in agreement: the whole Terms of use in a pop-up that can't be dismissed.
 * "I agree" unlocks only after scrolling to the end; "I don't agree" signs out at once.
 */
export function TermsGate({ terms, updated }: { terms: Terms; updated: boolean }) {
  const body = useRef<HTMLDivElement>(null);
  const [readToEnd, setReadToEnd] = useState(false);
  const [pending, setPending] = useState<"agree" | "decline" | null>(null);
  const [error, setError] = useState("");

  const check = () => {
    const el = body.current;
    if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 8) setReadToEnd(true);
  };

  useEffect(() => {
    check(); // a tall screen may show everything without scrolling
    body.current?.focus();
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
  });

  const agree = async () => {
    setPending("agree");
    setError("");
    const result = await acceptTerms(answer());
    if (!result.ok) {
      setPending(null);
      setError(result.message);
      return;
    }
    await finishSetup();
  };

  const decline = async () => {
    setPending("decline");
    await declineTerms(answer());
  };

  return (
    <div className="terms-gate" role="dialog" aria-modal="true" aria-labelledby="terms-gate-title" aria-describedby="terms-gate-hint">
      <div className="terms-gate-panel">
        <div className="terms-gate-head">
          <h1 id="terms-gate-title">{updated ? "We've updated our Terms of use" : "Terms of use"}</h1>
          <p id="terms-gate-hint">
            {updated ? "Please read the new version in full. " : "Please read the full terms. "}You can agree once you reach the end.
          </p>
        </div>
        <div className="terms-gate-body terms" ref={body} onScroll={check} tabIndex={0}>
          <TermsContent terms={terms} withContents={false} />
        </div>
        <div className="terms-gate-actions">
          {error && (
            <p className="form-msg error" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="button" onClick={decline} disabled={pending !== null}>
            {pending === "decline" ? "Signing out…" : "I don't agree"}
          </button>
          <button type="button" className="button primary" onClick={agree} disabled={!readToEnd || pending !== null}>
            {pending === "agree" ? "Saving…" : readToEnd ? "I agree" : "Scroll to the end to agree"}
          </button>
        </div>
      </div>
    </div>
  );
}
