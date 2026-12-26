"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** Asks the server for this page again, in place. */
export function TryAgain() {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <button type="button" className="button primary" disabled={busy} onClick={() => start(() => router.refresh())}>
      {busy ? "Trying…" : "Try again"}
    </button>
  );
}
