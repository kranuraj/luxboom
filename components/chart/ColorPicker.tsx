"use client";

import { Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { markSettingsChanged } from "@/lib/chart/settings-sync";

// The colour wheel loads the first time a colour box is opened.
const HexColorPicker = dynamic(() => import("react-colorful").then((m) => m.HexColorPicker), { ssr: false });

// A colour picker in the TradingView manner: a swatch that opens a palette (greys, then ten hues in
// light-to-dark shades), a custom colour, and an opacity slider. Values are #rrggbb, or #rrggbbaa
// below full opacity.

const GREYS = [
  "#ffffff",
  "#d1d4dc",
  "#b2b5be",
  "#9598a1",
  "#787b86",
  "#5d606b",
  "#434651",
  "#2a2e39",
  "#131722",
  "#000000",
];
/** The base colours (second row), then six rows of shades from light to dark. */
const BASE = [
  "#f23645",
  "#ff9800",
  "#ffeb3b",
  "#4caf50",
  "#089981",
  "#00bcd4",
  "#2962ff",
  "#673ab7",
  "#9c27b0",
  "#e91e63",
];
const SHADES = [
  [
    "#fccbcd",
    "#ffe0b2",
    "#fff9c4",
    "#c8e6c9",
    "#ace5dc",
    "#b2ebf2",
    "#bbd9fb",
    "#d1c4e9",
    "#e1bee7",
    "#f8bbd0",
  ],
  [
    "#faa1a4",
    "#ffcc80",
    "#fff59d",
    "#a5d6a7",
    "#70ccbd",
    "#80deea",
    "#90bff9",
    "#b39ddb",
    "#ce93d8",
    "#f48fb1",
  ],
  [
    "#f77c80",
    "#ffb74d",
    "#fff176",
    "#81c784",
    "#42bda8",
    "#4dd0e1",
    "#5b9cf6",
    "#9575cd",
    "#ba68c8",
    "#f06292",
  ],
  [
    "#f7525f",
    "#ffa726",
    "#ffee58",
    "#66bb6a",
    "#22ab94",
    "#26c6da",
    "#3179f5",
    "#7e57c2",
    "#ab47bc",
    "#ec407a",
  ],
  [
    "#b22833",
    "#f57c00",
    "#fbc02d",
    "#388e3c",
    "#056656",
    "#0097a7",
    "#1848cc",
    "#512da8",
    "#7b1fa2",
    "#c2185b",
  ],
  [
    "#801922",
    "#e65100",
    "#f57f17",
    "#1b5e20",
    "#00332a",
    "#006064",
    "#0c3299",
    "#311b92",
    "#4a148c",
    "#880e4f",
  ],
];

/** "#rrggbb" or "#rrggbbaa" → its colour part and opacity (0–100). */
export function splitColor(v: string): { hex: string; alpha: number } {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(v);
  if (!m) return { hex: "#000000", alpha: 100 };
  return {
    hex: `#${m[1].toLowerCase()}`,
    alpha: m[2] ? Math.round((parseInt(m[2], 16) / 255) * 100) : 100,
  };
}
export function joinColor(hex: string, alpha: number): string {
  if (alpha >= 100) return hex.toLowerCase();
  return (
    hex.toLowerCase() +
    Math.round((Math.max(0, alpha) / 100) * 255)
      .toString(16)
      .padStart(2, "0")
  );
}

const RECENT_KEY = "lb_recent_colors";
function readRecent(): string[] {
  try {
    const v = JSON.parse(
      window.localStorage.getItem(RECENT_KEY) ?? "[]",
    ) as unknown;
    return Array.isArray(v)
      ? v
          .filter(
            (c): c is string =>
              typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c),
          )
          .slice(0, 8)
      : [];
  } catch {
    return [];
  }
}
function addRecent(c: string) {
  try {
    window.localStorage.setItem(
      RECENT_KEY,
      JSON.stringify([c, ...readRecent().filter((x) => x !== c)].slice(0, 8)),
    );
    markSettingsChanged();
  } catch {
    // private mode: no recent colours
  }
}

type Props = { value: string; onChange: (v: string) => void; label: string };

export function ColorPicker({ value, onChange, label }: Props) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [hexText, setHexText] = useState("");
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const { hex, alpha } = splitColor(value);

  useEffect(() => setHexText(hex.slice(1).toUpperCase()), [hex]);

  // Fixed to the screen (the dialog's list scrolls), below the swatch or above when there's no room.
  useLayoutEffect(() => {
    if (!open || !btn.current || !pop.current) return;
    const b = btn.current.getBoundingClientRect();
    const p = pop.current.getBoundingClientRect();
    const m = 8;
    const left = Math.max(
      m,
      Math.min(b.right - p.width, window.innerWidth - p.width - m),
    );
    const below = b.bottom + 6;
    const top =
      below + p.height + m <= window.innerHeight
        ? below
        : Math.max(m, b.top - p.height - 6);
    setPos({ left, top });
  }, [open, custom]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!pop.current?.contains(t) && !btn.current?.contains(t))
        setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        btn.current?.focus();
      }
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const pick = (h: string) => onChange(joinColor(h, alpha));

  return (
    <>
      <button
        ref={btn}
        type="button"
        className="cp-swatch"
        aria-label={`${label} colour`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setPos(null);
          setCustom(false);
          setRecent(readRecent());
          setOpen(!open);
        }}
      >
        <span style={{ background: value }} />
      </button>
      {open &&
        createPortal(
          // On the page itself: inside a moving or scrolling bar the panel would be cut off.
          <div
            ref={pop}
            className="cp-pop"
            role="dialog"
            aria-label={`${label} colour`}
            style={
              pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0 }
            }
          >
            <div className="cp-grid" role="listbox" aria-label="Colours">
              {[GREYS, BASE].map((row, r) =>
                row.map((c) => (
                  <button
                    key={`${r}:${c}`}
                    type="button"
                    role="option"
                    aria-selected={c === hex}
                    aria-label={c}
                    title={c.toUpperCase()}
                    className={c === "#ffffff" ? "cp-cell white" : "cp-cell"}
                    style={{ background: c }}
                    onClick={() => pick(c)}
                  />
                )),
              )}
            </div>
            <div
              className="cp-grid cp-shades"
              role="listbox"
              aria-label="Shades"
            >
              {SHADES.map((row, r) =>
                row.map((c) => (
                  <button
                    key={`${r}:${c}`}
                    type="button"
                    role="option"
                    aria-selected={c === hex}
                    aria-label={c}
                    title={c.toUpperCase()}
                    className="cp-cell"
                    style={{ background: c }}
                    onClick={() => pick(c)}
                  />
                )),
              )}
            </div>
            <hr className="cp-rule" />
            <div
              className="cp-recent"
              role="listbox"
              aria-label="Recent colours"
            >
              {recent.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="option"
                  aria-selected={c === hex}
                  aria-label={c}
                  title={c.toUpperCase()}
                  className="cp-cell"
                  style={{ background: c }}
                  onClick={() => pick(c)}
                />
              ))}
              <button
                type="button"
                className="cp-add"
                aria-pressed={custom}
                aria-label="Custom colour"
                title="Custom colour"
                onClick={() => setCustom(!custom)}
              >
                <Plus size={18} strokeWidth={1.6} aria-hidden="true" />
              </button>
            </div>
            {custom && (
              <div className="cp-custom">
                <HexColorPicker
                  className="cp-wheel"
                  color={hex}
                  onChange={pick}
                />
                <div className="cp-custom-row">
                  <label className="cp-hex">
                    <span aria-hidden="true">#</span>
                    <input
                      value={hexText}
                      maxLength={6}
                      spellCheck={false}
                      aria-label="Hex colour"
                      onChange={(e) => {
                        const t = e.target.value
                          .replace(/[^0-9a-f]/gi, "")
                          .slice(0, 6);
                        setHexText(t.toUpperCase());
                        if (t.length === 6) pick(`#${t}`);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="cp-add-recent"
                    onClick={() => {
                      addRecent(hex);
                      setRecent(readRecent());
                      setCustom(false);
                    }}
                  >
                    Add
                  </button>
                </div>
              </div>
            )}
            <div className="cp-opacity">
              <span className="cp-opacity-label">Opacity</span>
              <div className="cp-opacity-row">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={alpha}
                  aria-label="Opacity"
                  style={{ "--cp-color": hex } as React.CSSProperties}
                  onChange={(e) =>
                    onChange(joinColor(hex, Number(e.target.value)))
                  }
                />
                <label className="cp-pct">
                  <input
                    inputMode="numeric"
                    value={alpha}
                    aria-label="Opacity percent"
                    onChange={(e) => {
                      const n = Number(e.target.value.replace(/\D/g, ""));
                      if (Number.isFinite(n))
                        onChange(joinColor(hex, Math.max(0, Math.min(100, n))));
                    }}
                  />
                  <span aria-hidden="true">%</span>
                </label>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/** Dot size as four dots, small to large. */
export function SizePicker({ value, onChange, label }: { value: number; onChange: (w: number) => void; label: string }) {
  return (
    <div className="cp-widths" role="radiogroup" aria-label={`${label} size`}>
      {[1, 2, 3, 4].map((w) => (
        <button key={w} type="button" role="radio" aria-checked={value === w} aria-label={`Size ${w}`} title={`Size ${w}`} onClick={() => onChange(w)}>
          <span className="cp-dot" style={{ width: 4 + w * 2, height: 4 + w * 2 }} />
        </button>
      ))}
    </div>
  );
}

/** Line thickness as four line samples, like TradingView's. */
export function WidthPicker({
  value,
  onChange,
  label,
  widths = [1, 2, 3, 4],
}: {
  value: number;
  onChange: (w: number) => void;
  label: string;
  widths?: number[];
}) {
  return (
    <div
      className="cp-widths"
      role="radiogroup"
      aria-label={`${label} thickness`}
    >
      {widths.map((w) => (
        <button
          key={w}
          type="button"
          role="radio"
          aria-checked={value === w}
          aria-label={`${w} px`}
          title={`${w} px`}
          onClick={() => onChange(w)}
        >
          <span style={{ height: w }} />
        </button>
      ))}
    </div>
  );
}
