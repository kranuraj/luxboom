"use client";

import Link from "next/link";
import { useState } from "react";
import { acceptTerms, finishSetup } from "@/app/welcome/actions";

/** The "I agree" checkbox, linking to the full terms. */
export function TermsCheckbox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="check terms-check">
      <input type="checkbox" required checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        I have read and agree to the{" "}
        <Link href="/terms" target="_blank" rel="noopener">
          Terms of use
        </Link>
        . LuxBoom is for education only and is not investment advice.
      </span>
    </label>
  );
}

/** Agreeing to the Terms of use before entering (first visit, or after the terms change). */
export function TermsForm() {
  const [agreed, setAgreed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreed) return setError("Tick the box to continue.");
    setPending(true);
    const result = await acceptTerms();
    if (!result.ok) {
      setPending(false);
      setError(result.message);
      return;
    }
    await finishSetup();
  };

  return (
    <form onSubmit={submit} className="profile-form">
      <TermsCheckbox checked={agreed} onChange={setAgreed} />
      <button type="submit" className="button primary" disabled={pending || !agreed}>
        {pending ? "Saving…" : "Agree and continue"}
      </button>
      {error && (
        <p className="form-msg error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
