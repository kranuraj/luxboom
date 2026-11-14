"use client";

import { PasswordInput } from "@/components/PasswordInput";
import { useState } from "react";
import { changeOwnPassword } from "@/app/profile/actions";
import { checkPassword, PASSWORD_MIN } from "@/lib/members";
import { createClient } from "@/lib/supabase/client";

/** First sign-in with a temporary password from the admin: the member picks their own. */
export function SetPasswordForm({ username }: { username: string | null }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = checkPassword(password) ?? (password === confirm ? null : "The two passwords don't match.");
    if (problem) return setError(problem);
    setPending(true);
    setError("");
    try {
      const result = await changeOwnPassword(password);
      if (!result.ok) {
        setPending(false);
        setError(result.message);
        return;
      }
      // A fresh session carries the cleared flag, so the next page lets them in. If that isn't
      // possible, sign out and let them sign in with the new password.
      const supabase = createClient();
      const { error: refreshError } = result.signInAgain ? { error: true } : await supabase.auth.refreshSession();
      if (refreshError) {
        await supabase.auth.signOut().catch(() => undefined);
        window.location.assign("/login?password=saved");
        return;
      }
      window.location.assign("/");
    } catch {
      setPending(false);
      setError("Something went wrong. Check your connection and try again.");
    }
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
        <PasswordInput id="new-password" required minLength={PASSWORD_MIN} maxLength={72} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <span className="field-hint">At least {PASSWORD_MIN} characters.</span>
      </div>
      <div className="field">
        <label htmlFor="confirm-password">Type it again</label>
        <PasswordInput id="confirm-password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </div>
      <button type="submit" className="button primary" disabled={pending}>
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
