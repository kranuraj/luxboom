"use client";

import { useState } from "react";
import { loginEmail } from "@/lib/members";
import { createClient } from "@/lib/supabase/client";

export function LoginForm({ linkError }: { linkError: boolean }) {
  const [mode, setMode] = useState<"password" | "link">(
    linkError ? "link" : "password",
  );
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(
    linkError ? "That sign-in link has expired. Request a new one." : "",
  );
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState("");

  // Email links are for the admin's own account; they never create new accounts.
  const sendLink = async (e: React.FormEvent) => {
    e.preventDefault();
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
    setPending(true);
    setError("");
    const { error } = await createClient().auth.signInWithPassword({
      email: loginEmail(username),
      password,
    });
    if (error) {
      setPending(false);
      setError(
        error.status === 429
          ? "Too many attempts. Wait a few minutes and try again."
          : "Wrong username or password.",
      );
      return;
    }
    // A full page load lets the server route the member (screener, profile or waiting page).
    window.location.assign("/");
  };

  return (
    <form onSubmit={signIn}>
      <div className="field">
        <label htmlFor="username">Username</label>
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
        <input
          id="password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <button
        type="submit"
        className="button primary"
        disabled={pending || !username || !password}
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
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
