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
  /** The TradingView username is the member's login and can only be changed by the admin. */
  lockedTradingview?: boolean;
};

export function ProfileForm({ action, name, tradingview, email, submitLabel, disabled, lockedTradingview }: Props) {
  const [state, formAction, pending] = useActionState(action, null);

  // The account menu reads the name from memory; drop it so the new name shows.
  useEffect(() => {
    if (state?.ok) cache.me = undefined;
  }, [state]);

  return (
    <form action={formAction} className="profile-form">
      {lockedTradingview ? (
        <div className="field">
          <label htmlFor="tradingview">Username</label>
          <input id="tradingview" name="tradingview" type="text" value={tradingview} readOnly aria-describedby="tradingview-hint" />
          <span className="field-hint" id="tradingview-hint">Your login and your TradingView username. Ask LuxBro to change it.</span>
        </div>
      ) : (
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
            aria-describedby="tradingview-hint"
          />
          <span className="field-hint" id="tradingview-hint">
            LuxBro uses this to share the invite-only indicators with you on TradingView.
          </span>
        </div>
      )}
      <div className="field">
        <label htmlFor="name">Your name (optional)</label>
        <input id="name" name="name" type="text" autoComplete="name" defaultValue={name} placeholder="Your full name" maxLength={80} disabled={disabled} />
      </div>
      {email && !lockedTradingview && (
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="text" value={email} readOnly disabled />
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
