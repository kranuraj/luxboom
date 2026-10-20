"use client";

import { useActionState } from "react";
import { completeProfile } from "./actions";

export function WelcomeForm({ name, tradingview, email }: { name: string; tradingview: string; email: string | null }) {
  const [state, action, pending] = useActionState(completeProfile, null);
  return (
    <form action={action}>
      <div className="field">
        <label htmlFor="name">Your name</label>
        <input id="name" name="name" type="text" required autoComplete="name" defaultValue={name} placeholder="Your full name" maxLength={80} />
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
        />
        <span className="field-hint">Used to give you access to the LuxBoom indicator on TradingView.</span>
      </div>
      {email && (
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" value={email} readOnly disabled />
        </div>
      )}
      <button type="submit" className="button primary" disabled={pending}>
        {pending ? "Saving…" : "Continue"}
      </button>
      {state?.error && (
        <p className="form-msg error" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
