"use client";

import { useState } from "react";
import { loginEmail } from "@/lib/members";
import { createClient } from "@/lib/supabase/client";

export function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError("");
    const { error } = await createClient().auth.signInWithPassword({ email: loginEmail(username), password });
    if (error) {
      setPending(false);
      setError(error.status === 429 ? "Too many attempts. Wait a few minutes and try again." : "Wrong username or password.");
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
      <button type="submit" className="button primary" disabled={pending || !username || !password}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
      {error && (
        <p className="form-msg error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
