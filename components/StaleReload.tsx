"use client";

import { useEffect } from "react";
import { reloadIfStale } from "@/lib/stale";

/** Site-wide: a page left open across an update reloads onto the new version instead of failing. */
export function StaleReload() {
  useEffect(() => {
    const onRejection = (e: PromiseRejectionEvent) => void reloadIfStale(e.reason);
    const onError = (e: ErrorEvent) => void reloadIfStale(e.error ?? e.message);
    window.addEventListener("unhandledrejection", onRejection);
    window.addEventListener("error", onError);
    return () => {
      window.removeEventListener("unhandledrejection", onRejection);
      window.removeEventListener("error", onError);
    };
  }, []);
  return null;
}
