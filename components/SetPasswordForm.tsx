"use client";

import { useState } from "react";
import { changeOwnPassword } from "@/app/profile/actions";
import { acceptTerms, finishSetup } from "@/app/welcome/actions";
import { TermsCheckbox } from "@/components/TermsForm";
import { checkPassword, PASSWORD_MIN } from "@/lib/members";
import { createClient } from "@/lib/supabase/client";

/** First sign-in with a temporary password from the admin: the member picks their own. */
export function SetPasswordForm({ username, needsTerms }: { username: string | null; needsTerms: boolean }) {
  const [agreed, setAgreed] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = checkPassword(password) ?? (password === confirm ? null : "The two passwords don't match.");
    if (problem) return setError(problem);
    if (needsTerms && !agreed) return setError("Tick the box to agree to the Terms of use.");
    setPending(true);
    setError("");
    const supabase = createClient();
    if (needsTerms) {
      const terms = await acceptTerms();
      if (!terms.ok) {
        setPending(false);
        setError(terms.message);
        return;
      }
    }
    const result = await changeOwnPassword(password);
    if (!result.ok) {
      setPending(false);
      setError(result.message);
      return;
    }
    // A fresh session carries the cleared flag, so the next page lets them in.
    await supabase.auth.refreshSession();
    await finishSetup();
  };

  return (
    <form onSubmit={save} className="profile-form">
      {username && (
        <div className="field">
          <label htmlFor="username">Username</label>
          <input id="username" type="text" value={username} readOnly autoComplete="username" />
        </div>
      )}
      <div className="field">
        <label htmlFor="new-password">New password</label>
        <input id="new-password" type="password" required minLength={PASSWORD_MIN} maxLength={72} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <span className="field-hint">At least {PASSWORD_MIN} characters.</span>
      </div>
      <div className="field">
        <label htmlFor="confirm-password">Type it again</label>
        <input id="confirm-password" type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </div>
      {needsTerms && <TermsCheckbox checked={agreed} onChange={setAgreed} />}
      <button type="submit" className="button primary" disabled={pending || (needsTerms && !agreed)}>
        {pending ? "Saving…" : "Save and continue"}
      </button>
      {error && (
        <p className="form-msg error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
