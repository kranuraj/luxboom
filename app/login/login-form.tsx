"use client";

import { PasswordInput } from "@/components/PasswordInput";
import { claimSession, reportLoginFailure } from "@/app/actions";
import Link from "next/link";
import { useState } from "react";
import { isMemberEmail, loginEmail } from "@/lib/members";
import { REMEMBER_COOKIE } from "@/lib/remember";
import { createClient } from "@/lib/supabase/client";

export function LoginForm({ linkError }: { linkError: boolean }) {
  const [mode, setMode] = useState<"password" | "link">(
    linkError ? "link" : "password",
  );
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(
    linkError ? "That sign-in link has expired. Request a new one." : "",
  );
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState("");

  // Email links are for the admin's own account; they never create new accounts.
  const sendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    // Usernames sit on internal addresses that have no inbox; they sign in with their password.
    if (isMemberEmail(email.trim().toLowerCase())) return setError("Use your username and password to sign in.");
    setPending(true);
    setError("");
    const { error } = await createClient().auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        shouldCreateUser: false,
      },
    });
    setPending(false);
    if (error && error.status === 429)
      return setError(
        "Too many links requested. Wait a few minutes and try again.",
      );
    // Same reply whether or not the address has an account, so it can't be used to probe for one.
    setSent(`If ${email.trim()} has an account, a sign-in link is on its way.`);
  };

  if (mode === "link") {
    return (
      <>
        <form onSubmit={sendLink}>
          <div className="field">
            <label htmlFor="email">Admin email</label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <button
            type="submit"
            className="button primary"
            disabled={pending || !email}
          >
            {pending ? "Sending link…" : "Email me a sign-in link"}
          </button>
          {(error || sent) && (
            <p
              className={error ? "form-msg error" : "form-msg"}
              role={error ? "alert" : "status"}
            >
              {error || sent}
            </p>
          )}
        </form>
        <button
          type="button"
          className="text-link"
          onClick={() => {
            setMode("password");
            setError("");
            setSent("");
          }}
        >
          Sign in with username and password
        </button>
      </>
    );
  }

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    // The login is kept in cookies; without them it can't work, so say so up front (and log it).
    if (!navigator.cookieEnabled) {
      setError("Your browser blocks cookies, so you can't stay signed in. Allow cookies for this site, or leave private mode.");
      void reportLoginFailure(username, "cookies_blocked").catch(() => {});
      return;
    }
    // Browsers older than about 2022 lack features the site relies on: noted in the log, sign-in still tried.
    const modern = typeof CSS !== "undefined" && CSS.supports?.("selector(:has(*))");
    if (!modern) void reportLoginFailure(username, "old_browser").catch(() => {});
    setPending(true);
    setError("");
    // Decides how long the sign-in cookies last (see lib/remember.ts). Unticked, this cookie
    // itself ends with the browser session too.
    document.cookie = remember
      ? `${REMEMBER_COOKIE}=1; path=/; max-age=34560000; samesite=lax; secure`
      : `${REMEMBER_COOKIE}=0; path=/; samesite=lax; secure`;
    const { error } = await createClient().auth.signInWithPassword({
      email: loginEmail(username),
      password,
    });
    if (error) {
      setPending(false);
      // So the admin can see why someone can't get in (Admin → Security log).
      void reportLoginFailure(username, error.code ?? (error.status === 429 ? "over_request_rate_limit" : error.name === "AuthRetryableFetchError" ? "network" : "unknown")).catch(() => {});
      // Say what actually went wrong, so a missing password isn't mistaken for a typo.
      setError(
        error.status === 429
          ? "Too many attempts. Wait a few minutes and try again."
          : error.code === "invalid_credentials"
            ? !isMemberEmail(loginEmail(username))
              ? "Members: sign in with your LuxBoom username (e.g. ash2026), not your email address. Admin: wrong email or password; no password set yet? Use the email link below."
              : "Wrong username or password. Forgot it? Message the LuxBoom team on TradingView for a new temporary password."
            : error.code === "email_not_confirmed"
              ? "This account isn't confirmed yet. Message the LuxBoom team on TradingView."
              : error.code === "email_provider_disabled"
                ? "Sign-in with a password is switched off right now. Message the LuxBoom team on TradingView."
                : "Couldn't sign in right now. Check your connection and try again.",
      );
      return;
    }
    // Registers this device; a member stays signed in on at most 3 devices (the least recently used is signed out).
    type Claim = { ok: boolean; message?: string; retry?: boolean };
    const fallback = (): Claim => ({ ok: true });
    let claim: Claim = await claimSession(username, false).catch(fallback);
    if (claim.retry) {
      // Give the browser a moment to store the new sign-in, then register it once more.
      await new Promise((r) => setTimeout(r, 800));
      claim = await claimSession(username, true).catch(fallback);
    }
    if (!claim.ok) {
      setPending(false);
      setError(claim.message ?? "Couldn't sign in right now. Try again.");
      return;
    }
    // A full page load lets the server route the member (screener, profile or waiting page).
    window.location.assign("/");
  };

  return (
    <form onSubmit={signIn}>
      <div className="field">
        <label htmlFor="username">Username or email</label>
        <input
          id="username"
          type="text"
          required
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <PasswordInput
          id="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <label className="check">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        <span>Remember me on this device</span>
      </label>
      <button
        type="submit"
        className="button primary"
        disabled={pending || !username || !password}
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <p className="login-terms">
        By signing in you agree to the <Link href="/terms">Terms of use</Link>.
      </p>
      {error && (
        <p className="form-msg error" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="text-link"
        onClick={() => {
          setMode("link");
          setError("");
        }}
      >
        Admin? Sign in with an email link
      </button>
    </form>
  );
}
