"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlarmClockPlus, Copy, Italic, Lock, LockOpen, Pencil, SlidersHorizontal, Tag, TextAlignCenter, TextAlignEnd, TextAlignStart, Trash2, Type } from "lucide-react";
import { ColorPicker } from "./ColorPicker";
import { markSettingsChanged } from "@/lib/chart/settings-sync";
import { channelFill } from "./channel";
import { SHAPES, SIZED, type DrawStyle, type ToolId } from "./tools";
import { inkOn, LINES, TAGGED, type Align, type VAlign } from "./words";

// The bar over a selected drawing, as on TradingView: colour, line width (1–4 px), line style, lock,
// clone and delete. Shapes: outline on/off with its colour, inside fill on/off with its colour.
// It always stays inside the chart, however it's dragged or the screen turns.

const POS_KEY = "lb_db_pos";
/** The lowest the bar's bottom edge may go: the end of the chart itself, above the footer line under it. */
const floorOf = (stage: HTMLElement) => {
  const top = stage.getBoundingClientRect().top;
  return (stage.querySelector(".ct-chart") ?? stage).getBoundingClientRect().bottom - top;
};
/** Where the bar was last dragged to, or null (never moved). */
function savedPos(): { x: number; y: number } | null {
  if (typeof window === "undefined") return null;
  try {
    const p = JSON.parse(window.localStorage.getItem(POS_KEY) ?? "null");
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null;
  } catch {
    return null;
  }
}
const WEIGHTS = [
  { w: 300, label: "Small" },
  { w: 400, label: "Regular" },
  { w: 600, label: "Semi-bold" },
  { w: 700, label: "Bold" },
];
/** One-tap looks for a text: its words, chip and border. */
const CHIPS: { name: string; look: Pick<DrawStyle, "color" | "fill" | "fillOn" | "border" | "borderOn"> }[] = [
  { name: "Plain", look: { color: "#2962ff", fillOn: false, borderOn: false } },
  { name: "Outline", look: { color: "#2962ff", fillOn: false, border: "#2962ff", borderOn: true } },
  { name: "Soft blue", look: { color: "#2962ff", fill: "#2962ff29", fillOn: true, borderOn: false } },
  { name: "Soft green", look: { color: "#089981", fill: "#08998129", fillOn: true, borderOn: false } },
  { name: "Soft red", look: { color: "#f23645", fill: "#f2364529", fillOn: true, borderOn: false } },
  { name: "Dark", look: { color: "#ffffff", fill: "#2a2e39", fillOn: true, borderOn: false } },
  { name: "Amber", look: { color: "#131722", fill: "#ffb74d", fillOn: true, borderOn: false } },
  { name: "Blue", look: { color: "#ffffff", fill: "#2962ff", fillOn: true, borderOn: false } },
  { name: "Green", look: { color: "#ffffff", fill: "#056656", fillOn: true, borderOn: false } },
  { name: "Red", look: { color: "#ffffff", fill: "#b22833", fillOn: true, borderOn: false } },
];
const ALIGNS: { a: Align; label: string; Icon: typeof TextAlignStart }[] = [
  { a: "left", label: "Left", Icon: TextAlignStart },
  { a: "center", label: "Centre", Icon: TextAlignCenter },
  { a: "right", label: "Right", Icon: TextAlignEnd },
];
const SIZES = [10, 12, 14, 16, 20, 24, 28, 32, 40, 48];

type Props = {
  tool: ToolId;
  style: DrawStyle;
  onChange: (s: DrawStyle) => void;
  onDelete: () => void;
  onClone: () => void;
  locked: boolean;
  onLock: () => void;
  /** Lines and channels: make a price alert on this drawing. */
  onAlert?: () => void;
  /** Lines, channels and shapes: write on the drawing. */
  onWords?: () => void;
  words?: boolean;
  onNoWords?: () => void;
};

export function DrawingBar({ tool, style: s, onChange, onDelete, onClone, locked, onLock, onAlert, onWords, words, onNoWords }: Props) {
  const shape = SHAPES.has(tool);
  const channel = tool === "parallelStraightLine";
  const text = tool === "lbText";
  const emoji = tool === "lbEmoji";
  const set = (patch: Partial<DrawStyle>) => onChange({ ...s, ...patch });
  const [open, setOpen] = useState<"width" | "dash" | "chip" | "align" | "words" | "channel" | null>(null);
  const flip = (m: NonNullable<typeof open>) => setOpen(open === m ? null : m);

  // Dragged anywhere over the chart by its grip; the place is remembered (a share of the chart area).
  const ref = useRef<HTMLDivElement>(null);
  // Read before the first paint, so the bar opens in its place instead of jumping there.
  const [pos, setPos] = useState<{ x: number; y: number } | null>(savedPos);
  // Kept fully inside the chart: after any change of size (a phone turning, the bar growing) it's
  // pulled back in from whichever edge it went past.
  useLayoutEffect(() => {
    const fit = () => {
      const bar = ref.current;
      const stage = bar?.offsetParent as HTMLElement | null;
      if (!bar || !stage) return;
      const st = stage.getBoundingClientRect();
      const b = bar.getBoundingClientRect();
      const floor = floorOf(stage);
      const x = Math.min(Math.max(b.left - st.left, 4), Math.max(4, st.width - b.width - 4));
      const y = Math.min(Math.max(b.top - st.top, 4), Math.max(4, floor - b.height - 4));
      if (Math.abs(x - (b.left - st.left)) > 0.5 || Math.abs(y - (b.top - st.top)) > 0.5) {
        bar.style.left = `${x}px`;
        bar.style.top = `${y}px`;
        bar.style.transform = "none";
      }
    };
    fit();
    const stage = ref.current?.offsetParent as HTMLElement | null;
    const ro = new ResizeObserver(fit);
    if (stage) ro.observe(stage);
    if (ref.current) ro.observe(ref.current);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  });
  // An open menu stays on the screen: slid in from the right edge, and above the bar when there's no room below.
  useLayoutEffect(() => {
    const pop = ref.current?.querySelector<HTMLElement>(".db-pop");
    if (!open || !pop) return;
    const b = pop.getBoundingClientRect();
    const m = 8;
    // Its full size, not the slightly smaller one it opens from.
    const right = (pop.offsetParent?.getBoundingClientRect().left ?? 0) + pop.offsetLeft + pop.offsetWidth;
    if (right > window.innerWidth - m) pop.style.left = `${pop.offsetLeft + window.innerWidth - m - right}px`;
    if (b.bottom > window.innerHeight - m && ref.current!.getBoundingClientRect().top > b.height + m) {
      pop.style.top = "auto";
      pop.style.bottom = "calc(100% + 8px)";
    }
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Element;
      if (!t.closest?.(".cp-pop") && !(t.closest?.(".db-menu") && ref.current?.contains(t))) setOpen(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".cp-pop")) return;
      e.stopPropagation();
      setOpen(null);
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", esc, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", esc, true);
    };
  }, [open]);
  const drag = (e: React.PointerEvent) => {
    const bar = ref.current;
    const stage = bar?.offsetParent as HTMLElement | null;
    if (!bar || !stage) return;
    e.preventDefault();
    e.stopPropagation();
    const st = stage.getBoundingClientRect();
    const b = bar.getBoundingClientRect();
    const floor = floorOf(stage);
    const dx = e.clientX - b.left;
    const dy = e.clientY - b.top;
    let last = pos;
    const move = (ev: PointerEvent) => {
      const x = Math.min(Math.max(ev.clientX - dx - st.left, 4), Math.max(4, st.width - b.width - 4));
      const y = Math.min(Math.max(ev.clientY - dy - st.top, 4), Math.max(4, floor - b.height - 4));
      last = { x: x / st.width, y: y / st.height };
      bar.style.left = `${x}px`;
      bar.style.top = `${y}px`;
      bar.style.transform = "none";
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (!last) return;
      setPos(last);
      try {
        window.localStorage.setItem(POS_KEY, JSON.stringify(last));
      } catch {
        // private mode
      }
      markSettingsChanged();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div
      ref={ref}
      className="db"
      role="toolbar"
      aria-label="Drawing style"
      onMouseDown={(e) => e.stopPropagation()}
      style={pos ? { left: `${(pos.x * 100).toFixed(2)}%`, top: `${(pos.y * 100).toFixed(2)}%`, transform: "none" } : undefined}
    >
      <span className="db-grip" onPointerDown={drag} title="Drag to move" aria-hidden="true">
        <svg width="8" height="16" viewBox="0 0 8 16"><g fill="currentColor"><circle cx="2" cy="3" r="1.3" /><circle cx="6" cy="3" r="1.3" /><circle cx="2" cy="8" r="1.3" /><circle cx="6" cy="8" r="1.3" /><circle cx="2" cy="13" r="1.3" /><circle cx="6" cy="13" r="1.3" /></g></svg>
      </span>
      {!emoji && (
        <div className="db-group">
          {shape && <Toggle on={s.lineOn !== false} label="Outline" onClick={() => set({ lineOn: s.lineOn === false })} />}
          <ColorPicker label={shape ? "Outline" : text ? "Text" : "Line"} value={s.color} onChange={(color) => set({ color, ...(shape ? { lineOn: true } : {}) })} />
        </div>
      )}
      {shape && (
        <div className="db-group">
          <Toggle on={Boolean(s.fillOn)} label="Fill" onClick={() => set({ fillOn: !s.fillOn })} />
          <ColorPicker label="Fill" value={s.fill ?? "#2962ff33"} onChange={(f) => set({ fill: f, fillOn: true })} />
        </div>
      )}
      {!text && !emoji && (
        <div className="db-group db-menu">
          <button type="button" className="db-btn db-wide" aria-label="Line width" aria-haspopup="true" aria-expanded={open === "width"} title="Line width" onClick={() => setOpen(open === "width" ? null : "width")}>
            <span className="db-line" style={{ height: s.width }} aria-hidden="true" />
            <span className="db-px">{s.width}px</span>
          </button>
          {open === "width" && (
            <div className="db-pop" role="menu">
              {[1, 2, 3, 4].map((w) => (
                <button key={w} type="button" role="menuitemradio" aria-checked={s.width === w} onClick={() => { set({ width: w }); setOpen(null); }}>
                  <span className="db-line" style={{ height: w }} aria-hidden="true" />
                  {w}px
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {!text && !emoji && (
        <div className="db-group db-menu">
          <button type="button" className="db-btn" aria-label="Line style" aria-haspopup="true" aria-expanded={open === "dash"} title="Line style" onClick={() => setOpen(open === "dash" ? null : "dash")}>
            <DashIcon dash={s.dash} />
          </button>
          {open === "dash" && (
            <div className="db-pop" role="menu">
              {(["solid", "dashed", "dotted"] as const).map((d) => (
                <button key={d} type="button" role="menuitemradio" aria-checked={s.dash === d} onClick={() => { set({ dash: d }); setOpen(null); }}>
                  <DashIcon dash={d} />
                  {d === "solid" ? "Line" : d === "dashed" ? "Dashed line" : "Dotted line"}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {text && (
        <div className="db-group db-menu">
          <button type="button" className="db-btn db-wide" aria-label="Chip look" aria-haspopup="dialog" aria-expanded={open === "chip"} title="Background and border" onClick={() => flip("chip")}>
            <ChipSample s={s} />
          </button>
          {open === "chip" && (
            <div className="db-pop db-card" role="dialog" aria-label="Chip look">
              <div className="db-chips">
                {CHIPS.map(({ name, look }) => {
                  const on = s.color === look.color && Boolean(s.fillOn) === look.fillOn && Boolean(s.borderOn) === look.borderOn && (!look.fillOn || s.fill === look.fill);
                  return (
                    <button key={name} type="button" className="db-chip" aria-label={name} aria-pressed={on} title={name} onClick={() => set(look)}>
                      <ChipSample s={{ ...s, ...look }} />
                    </button>
                  );
                })}
              </div>
              <div className="db-row">
                <span>Background</span>
                <ColorPicker label="Background" value={s.fill ?? "#2962ff33"} onChange={(fill) => set({ fill, fillOn: true })} />
                <Toggle on={Boolean(s.fillOn)} label="Background" onClick={() => set({ fillOn: !s.fillOn, fill: s.fill ?? "#2962ff33" })} />
              </div>
              <div className="db-row">
                <span>Border</span>
                <ColorPicker label="Border" value={s.border ?? s.color} onChange={(border) => set({ border, borderOn: true })} />
                <Toggle on={Boolean(s.borderOn)} label="Border" onClick={() => set({ borderOn: !s.borderOn, border: s.border ?? s.color })} />
              </div>
            </div>
          )}
        </div>
      )}
      {SIZED.has(tool) && !emoji && (
        <label className="db-group db-size" title="Size">
          <select value={s.size ?? (emoji ? 28 : 14)} onChange={(e) => set({ size: Number(e.target.value) })} aria-label="Size">
            {SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
      {text && (
        <div className="db-group db-menu">
          <button type="button" className="db-btn" aria-label="Text options" aria-haspopup="dialog" aria-expanded={open === "align"} title="Weight, italic, alignment and wrapping" onClick={() => flip("align")}>
            <Type size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
          {open === "align" && (
            <div className="db-pop db-card" role="dialog" aria-label="Text options">
              <div className="db-seg db-weights" role="radiogroup" aria-label="Font weight">
                {WEIGHTS.map(({ w, label }) => (
                  <button key={w} type="button" role="radio" aria-checked={(s.weight ?? 400) === w} aria-label={label} title={label} style={{ fontWeight: w }} onClick={() => set({ weight: w })}>
                    Aa
                  </button>
                ))}
              </div>
              <div className="db-row">
                <div className="db-seg" role="radiogroup" aria-label="Alignment">
                  {ALIGNS.map(({ a, label, Icon }) => (
                    <button key={a} type="button" role="radio" aria-checked={(s.align ?? "left") === a} aria-label={label} title={label} onClick={() => set({ align: a })}>
                      <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  ))}
                </div>
                <button type="button" className="db-btn" aria-label="Italic" aria-pressed={Boolean(s.italic)} title="Italic" onClick={() => set({ italic: !s.italic })}>
                  <Italic size={16} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </div>
              <div className="db-row">
                <span>Wrap long lines</span>
                <Toggle on={Boolean(s.wrap)} label="Wrap long lines" onClick={() => set({ wrap: s.wrap ? undefined : 180 })} />
              </div>
              <p className="db-note">Or drag the round handle on its right edge.</p>
            </div>
          )}
        </div>
      )}
      {channel && (
        <div className="db-group db-menu">
          <button type="button" className="db-btn" aria-label="Channel lines" aria-haspopup="dialog" aria-expanded={open === "channel"} title="Fill, middle line, extend and more lines" onClick={() => flip("channel")}>
            <SlidersHorizontal size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
          {open === "channel" && (
            <div className="db-pop db-card" role="dialog" aria-label="Channel lines">
              <div className="db-row">
                <span>Fill</span>
                <ColorPicker label="Fill" value={channelFill(s)} onChange={(fill) => set({ fill, fillOn: true })} />
                <Toggle on={s.fillOn !== false} label="Fill" onClick={() => set({ fillOn: s.fillOn === false })} />
              </div>
              {([
                ["Middle line", s.mid !== false, { mid: s.mid === false ? undefined : false }],
                ["Extend left", Boolean(s.extL), { extL: s.extL ? undefined : true }],
                ["Extend right", Boolean(s.extR), { extR: s.extR ? undefined : true }],
                ["Quarter lines", Boolean(s.quarters), { quarters: s.quarters ? undefined : true }],
                ["Outer lines", Boolean(s.outer), { outer: s.outer ? undefined : true }],
              ] as [string, boolean, Partial<DrawStyle>][]).map(([label, on, patch]) => (
                <div key={label} className="db-row">
                  <span>{label}</span>
                  <Toggle on={on} label={label} onClick={() => set(patch)} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {TAGGED.has(tool) && (
        <div className="db-group">
          <button type="button" className="db-btn" aria-label="Price tag on the scale" aria-pressed={s.tag !== false} title={s.tag === false ? "Show the price tag" : "Hide the price tag"} onClick={() => set({ tag: s.tag === false ? undefined : false })}>
            <Tag size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      )}
      {onWords && text && (
        <div className="db-group">
          <button type="button" className="db-btn" aria-label="Edit text" title="Edit text" onClick={onWords}>
            <Pencil size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      )}
      {onWords && !text && (
        <div className="db-group db-menu">
          <button type="button" className="db-btn" aria-label={words ? "Text" : "Add text"} aria-pressed={Boolean(words)} aria-haspopup={words ? "dialog" : undefined} aria-expanded={words ? open === "words" : undefined} title={words ? "Text" : "Add text"} onClick={() => (words ? flip("words") : onWords())}>
            <Type size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
          {open === "words" && words && (
            <div className="db-pop db-card" role="dialog" aria-label="Text">
              <div className="db-row">
                <ColorPicker label="Text" value={s.textColor ?? (LINES.has(tool) && s.valign === "middle" ? inkOn(s.color) : s.color.slice(0, 7))} onChange={(textColor) => set({ textColor })} />
                <label className="db-size">
                  <select value={s.size ?? 14} onChange={(e) => set({ size: Number(e.target.value) })} aria-label="Text size">
                    {SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
                <button type="button" className="db-btn db-b" aria-label="Bold" aria-pressed={(s.weight ?? 400) >= 600} title="Bold" onClick={() => set({ weight: (s.weight ?? 400) >= 600 ? 400 : 700 })}>B</button>
                <button type="button" className="db-btn" aria-label="Italic" aria-pressed={Boolean(s.italic)} title="Italic" onClick={() => set({ italic: !s.italic })}>
                  <Italic size={16} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </div>
              <Places line={LINES.has(tool)} align={s.align ?? "center"} valign={s.valign ?? (LINES.has(tool) ? "top" : "middle")} onPick={(align, valign) => set({ align, valign })} />
              <button type="button" onClick={() => { setOpen(null); onWords(); }}>
                <Pencil size={16} strokeWidth={1.8} aria-hidden="true" />
                Edit text
              </button>
              <button type="button" onClick={() => { setOpen(null); onNoWords?.(); }}>
                <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />
                Remove text
              </button>
            </div>
          )}
        </div>
      )}
      <div className="db-group">
        {onAlert && (
          <button type="button" className="db-btn" aria-label="Add alert on drawing" title="Add alert" onClick={onAlert}>
            <AlarmClockPlus size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="db-btn" aria-label={locked ? "Unlock drawing" : "Lock drawing"} aria-pressed={locked} title={locked ? "Unlock" : "Lock"} onClick={onLock}>
          {locked ? <Lock size={16} strokeWidth={1.8} aria-hidden="true" /> : <LockOpen size={16} strokeWidth={1.8} aria-hidden="true" />}
        </button>
        <button type="button" className="db-btn" aria-label="Clone drawing" title="Clone" onClick={onClone}>
          <Copy size={16} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <button type="button" className="db-btn" aria-label="Delete drawing" title="Delete" onClick={onDelete}>
          <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function ChipSample({ s }: { s: DrawStyle }) {
  return (
    <span className="db-sample" aria-hidden="true" style={{ color: s.color, background: s.fillOn ? s.fill : undefined, borderColor: s.borderOn ? (s.border ?? s.color) : "transparent" }}>
      Aa
    </span>
  );
}

/** Where the words sit: nine places on a small picture of the line or the shape. */
function Places({ line, align, valign, onPick }: { line: boolean; align: Align; valign: VAlign; onPick: (a: Align, v: VAlign) => void }) {
  const rows: { v: VAlign; label: string }[] = [
    { v: "top", label: line ? "Above" : "Top" },
    { v: "middle", label: line ? "On the line" : "Middle" },
    { v: "bottom", label: line ? "Below" : "Bottom" },
  ];
  return (
    <div className="db-places" data-line={line ? "" : undefined} role="radiogroup" aria-label="Text position">
      {rows.map(({ v, label }) =>
        ALIGNS.map(({ a, label: side }) => (
          <button key={v + a} type="button" role="radio" aria-checked={v === valign && a === align} aria-label={`${label}, ${side.toLowerCase()}`} title={`${label}, ${side.toLowerCase()}`} onClick={() => onPick(a, v)}>
            <span aria-hidden="true" />
          </button>
        )),
      )}
    </div>
  );
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="switch" className="db-toggle" aria-checked={on} aria-label={label} title={`${label} ${on ? "on" : "off"}`} onClick={onClick}>
      <span aria-hidden="true" />
    </button>
  );
}

function DashIcon({ dash }: { dash: DrawStyle["dash"] }) {
  return (
    <svg width="22" height="10" viewBox="0 0 22 10" aria-hidden="true">
      <line x1="1" y1="5" x2="21" y2="5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray={dash === "dashed" ? "5 3" : dash === "dotted" ? "0.1 4" : undefined} />
    </svg>
  );
}
