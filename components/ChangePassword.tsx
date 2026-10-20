"use client";

import { useState } from "react";
import { checkPassword, PASSWORD_MIN } from "@/lib/members";
import { createClient } from "@/lib/supabase/client";

export function ChangePassword({ disabled }: { disabled?: boolean }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, setPending] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = checkPassword(password) ?? (password === confirm ? null : "The two passwords don't match.");
    if (problem) return setState({ ok: false, message: problem });
    setPending(true);
    const { error } = await createClient().auth.updateUser({ password });
    setPending(false);
    if (error) {
      setState({ ok: false, message: /different|same/i.test(error.message) ? "Choose a password you haven't used here." : "Couldn't change the password. Try again." });
      return;
    }
    setPassword("");
    setConfirm("");
    setState({ ok: true, message: "Password changed. Use it next time you sign in." });
  };

  return (
    <form onSubmit={save} className="profile-form">
      <div className="field">
        <label htmlFor="new-password">New password</label>
        <input id="new-password" type="password" required minLength={PASSWORD_MIN} maxLength={72} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={disabled} />
        <p className="field-hint">At least {PASSWORD_MIN} characters.</p>
      </div>
      <div className="field">
        <label htmlFor="confirm-password">Type it again</label>
        <input id="confirm-password" type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} disabled={disabled} />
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
