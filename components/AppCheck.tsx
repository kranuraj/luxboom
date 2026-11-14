"use client";

import { useEffect, useState } from "react";

/**
 * Diagnostics for installing LuxBoom as an app, shown only with ?appcheck=1: how the page is
 * running, whether the browser offers installation, and what it sees of the manifest and worker.
 */
export function AppCheck() {
  const [rows, setRows] = useState<[string, string][] | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("appcheck") !== "1") return;
    let offered = false;
    const onOffer = () => {
      offered = true;
    };
    window.addEventListener("beforeinstallprompt", onOffer);
    const run = async () => {
      const mode = ["fullscreen", "standalone", "minimal-ui", "browser"].find((m) => window.matchMedia(`(display-mode: ${m})`).matches) ?? "unknown";
      let manifest = "not found";
      try {
        const res = await fetch("/manifest.webmanifest", { cache: "no-store" });
        const m = res.ok ? await res.json() : null;
        manifest = res.ok ? `${res.status} · ${m?.name} · ${m?.display} · ${m?.icons?.length} icons` : `HTTP ${res.status}`;
      } catch (e) {
        manifest = `error: ${(e as Error).message}`;
      }
      let worker = "not supported";
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        worker = reg ? `registered (${reg.active ? "active" : "starting"})${navigator.serviceWorker.controller ? ", controlling" : ", not yet controlling"}` : "not registered";
      }
      const related = "getInstalledRelatedApps" in navigator ? "supported" : "n/a";
      setRows([
        ["Running as", mode],
        ["Install offered by browser", offered ? "yes" : "no (yet)"],
        ["Manifest", manifest],
        ["Service worker", worker],
        ["Secure page", window.isSecureContext ? "yes" : "no"],
        ["Related apps API", related],
        ["Browser", navigator.userAgent],
      ]);
    };
    const timer = window.setTimeout(run, 2500);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onOffer);
    };
  }, []);

  if (!rows) return null;
  return (
    <div className="app-check" role="status">
      <strong>App check</strong>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
