"use client";

import { useActionState, useEffect } from "react";
import type { ProfileState } from "@/app/welcome/actions";
import { cache } from "@/lib/client-data";

type Props = {
  action: (state: ProfileState, formData: FormData) => Promise<ProfileState>;
  name: string;
  tradingview: string;
  email: string | null;
  submitLabel: string;
  disabled?: boolean;
};

export function ProfileForm({ action, name, tradingview, email, submitLabel, disabled }: Props) {
  const [state, formAction, pending] = useActionState(action, null);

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
