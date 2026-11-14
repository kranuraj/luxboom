"use client";

import { PasswordInput } from "@/components/PasswordInput";
import { useState } from "react";
import { changeOwnPassword } from "@/app/profile/actions";
import { checkPassword, PASSWORD_MIN } from "@/lib/members";
import { createClient } from "@/lib/supabase/client";

/** showLinkHint: only the admin signs in by email link, so only they can skip the current password. */
export function ChangePassword({ disabled, showLinkHint }: { disabled?: boolean; showLinkHint?: boolean }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, setPending] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = checkPassword(password) ?? (password === confirm ? null : "The two passwords don't match.");
    if (problem) return setState({ ok: false, message: problem });
    setPending(true);
    try {
      const result = await changeOwnPassword(password, current);
      setState(result);
      if (result.ok) {
        setCurrent("");
        setPassword("");
        setConfirm("");
        await createClient().auth.refreshSession();
      }
    } catch {
      setState({ ok: false, message: "Something went wrong. Check your connection and try again." });
    }
    setPending(false);
  };

  return (
    <form onSubmit={save} className="profile-form">
      <div className="field">
        <label htmlFor="current-password">Current password</label>
        <PasswordInput id="current-password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} disabled={disabled} />
        {showLinkHint && <p className="field-hint">Signed in with an email link in the last few minutes? You can leave this empty.</p>}
      </div>
      <div className="field-pair">
      <div className="field">
        <label htmlFor="new-password">New password</label>
        <PasswordInput id="new-password" required minLength={PASSWORD_MIN} maxLength={72} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={disabled} />
        <p className="field-hint">At least {PASSWORD_MIN} characters.</p>
      </div>
      <div className="field">
        <label htmlFor="confirm-password">Confirm new password</label>
        <PasswordInput id="confirm-password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} disabled={disabled} />
      </div>
      </div>
      <button type="submit" className="button primary" disabled={pending || disabled}>
        {pending ? "Saving…" : "Change password"}
      </button>
      {state && (
        <p className={state.ok ? "form-msg" : "form-msg error"} role={state.ok ? "status" : "alert"}>
          {state.message}
        </p>
      )}
    </form>
  );
}
