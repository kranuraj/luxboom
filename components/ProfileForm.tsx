"use client";

import { useActionState, useEffect } from "react";
import type { ProfileState } from "@/app/welcome/actions";
import { cache } from "@/lib/client-data";
import { checkPassword, PASSWORD_MIN } from "@/lib/members";
import { createClient } from "@/lib/supabase/client";

type Props = {
  action: (state: ProfileState, formData: FormData) => Promise<ProfileState>;
  name: string;
  tradingview: string;
  email: string | null;
  submitLabel: string;
  disabled?: boolean;
  /** Also ask for a new password (the member is on a temporary one from the admin). */
  setPassword?: boolean;
};

export function ProfileForm({ action, name, tradingview, email, submitLabel, disabled, setPassword }: Props) {
  // With a new password, it's saved first in the browser; then the details go to the server.
  const [state, formAction, pending] = useActionState(async (prev: ProfileState, formData: FormData): Promise<ProfileState> => {
    if (setPassword) {
      const password = String(formData.get("new-password") ?? "");
      const problem = checkPassword(password) ?? (password === formData.get("confirm-password") ? null : "The two passwords don't match.");
      if (problem) return { ok: false, message: problem };
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password, data: { temp_password: false } });
      if (error) {
        return { ok: false, message: /different|same/i.test(error.message) ? "Choose a new password, not the temporary one." : "Couldn't save your password. Try again." };
      }
      await supabase.auth.refreshSession();
    }
    return action(prev, formData);
  }, null);

  // The account menu reads the name from memory; drop it so the new name shows.
  useEffect(() => {
    if (state?.ok) cache.me = undefined;
  }, [state]);

  return (
    <form action={formAction} className="profile-form">
      <div className="field">
        <label htmlFor="name">Your name</label>
        <input id="name" name="name" type="text" required autoComplete="name" defaultValue={name} placeholder="Your full name" maxLength={80} disabled={disabled} />
      </div>
      <div className="field">
        <label htmlFor="tradingview">TradingView username</label>
        <input
          id="tradingview"
          name="tradingview"
          type="text"
          required
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={tradingview}
          placeholder="e.g. luxbro"
          maxLength={40}
          disabled={disabled}
        />
        <span className="field-hint">Used to give you access to the LuxBoom indicator on TradingView.</span>
      </div>
      {email && (
        <div className="field">
          <label htmlFor="email">{email.startsWith("@") ? "Username" : "Email"}</label>
          <input id="email" type="text" value={email.replace(/^@/, "")} readOnly disabled />
        </div>
      )}
      {setPassword && (
        <>
          <div className="field">
            <label htmlFor="new-password">Choose your password</label>
            <input id="new-password" name="new-password" type="password" required minLength={PASSWORD_MIN} maxLength={72} autoComplete="new-password" />
            <span className="field-hint">At least {PASSWORD_MIN} characters. Replaces the temporary password you were given.</span>
          </div>
          <div className="field">
            <label htmlFor="confirm-password">Type it again</label>
            <input id="confirm-password" name="confirm-password" type="password" required autoComplete="new-password" />
          </div>
        </>
      )}
      <button type="submit" className="button primary" disabled={pending || disabled}>
        {pending ? "Saving…" : submitLabel}
      </button>
      {state && (
        <p className={state.ok ? "form-msg" : "form-msg error"} role={state.ok ? "status" : "alert"}>
          {state.message}
        </p>
      )}
    </form>
  );
}
