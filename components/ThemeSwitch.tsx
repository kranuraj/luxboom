"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSlide } from "@/lib/motion";
import { applyTheme, type SiteTheme } from "@/lib/site-theme";

type Mode = SiteTheme;

const MODES: [Mode, string, typeof Sun][] = [
  ["light", "Light", Sun],
  ["dark", "Dark", Moon],
  ["system", "System", Monitor],
];

/** Light, dark or the device's setting, for the whole site. Kept in a cookie for a year. */
export function ThemeSwitch({ noSystem = false }: { noSystem?: boolean }) {
  const [mode, setMode] = useState<Mode>("light");
  useEffect(() => {
    const t = document.documentElement.dataset.theme;
    const m: Mode = t === "dark" || t === "system" ? t : "light";
    // Without a System choice, show what the device setting resolves to.
    setMode(noSystem && m === "system" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const row = useRef<HTMLDivElement>(null);
  useSlide(row);

  const pick = (m: Mode) => {
    setMode(m);
    applyTheme(m);
  };

  return (
    <div className="theme-switch" ref={row} role="radiogroup" aria-label="Appearance">
      {MODES.filter(([m]) => !noSystem || m !== "system").map(([m, label, Icon]) => (
        <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => pick(m)}>
          <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
