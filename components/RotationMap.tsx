"use client";

import { Check, Copy, Download, Share2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { shortDate } from "@/lib/dates";
import { STATE_HINT, STATE_LABEL, type Theme, type ThemeFeed, type ThemeState } from "@/lib/themes";
import { useModalFocus } from "@/lib/use-modal-focus";

// Drawn with inline attributes only (no CSS classes), so the same SVG can be turned into a share image.
const SIZE = 640;
const PAD = 46;
const MID = SIZE / 2;
const FONT = "Helvetica, Arial, sans-serif";

const COLOR: Record<ThemeState, string> = {
  leading: "#227728",
  emerging: "#9c27b0",
  fading: "#b7791f",
  lagging: "#8a909c",
};

const QUADRANTS: { state: ThemeState; x: number; y: number; fill: string; anchor: "start" | "end"; ty: number }[] = [
  { state: "emerging", x: PAD - 30, y: PAD - 30, fill: "#f8eefa", anchor: "start", ty: PAD - 12 },
  { state: "leading", x: MID, y: PAD - 30, fill: "#edf6ee", anchor: "end", ty: PAD - 12 },
  { state: "lagging", x: PAD - 30, y: MID, fill: "#f4f5f7", anchor: "start", ty: SIZE - PAD + 22 },
  { state: "fading", x: MID, y: MID, fill: "#fff8e1", anchor: "end", ty: SIZE - PAD + 22 },
];

type Filter = "all" | "rising" | "ignition";

const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["rising", "Leading & Emerging"],
  ["ignition", "Ignition"],
];

type Props = {
  open: boolean;
  onClose: () => void;
  feed: ThemeFeed;
  /** Share images are for the admin, like the screener's. */
  canShare: boolean;
};

export function RotationDrawer({ open, onClose, feed, canShare }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<number | null>(null);
  const [wide, setWide] = useState(true);
  useModalFocus(open, panel);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    const media = window.matchMedia("(min-width: 600px)");
    setWide(media.matches);
    const onMedia = () => setWide(media.matches);
    media.addEventListener("change", onMedia);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      media.removeEventListener("change", onMedia);
    };
  }, [open, onClose]);

  const themes = useMemo(
    () =>
      feed.themes.filter(
        (t) =>
          (t.trail?.length ?? 0) > 0 &&
          (filter === "all" || (filter === "rising" ? t.state === "leading" || t.state === "emerging" : t.ignition?.on)),
      ),
    [feed, filter],
  );

  return (
    <div className="drawer rotation-drawer" data-open={open} aria-hidden={!open} inert={!open}>
      <div className="drawer-scrim" onClick={onClose} />
      <div className="drawer-panel rotation-panel" role="dialog" aria-modal="true" aria-labelledby="rotation-title" ref={panel}>
        <div className="drawer-head">
          <div>
            <h2 id="rotation-title">Rotation map</h2>
            <p className="rotation-sub">
              Last 5 weeks, one dot a week · as of {shortDate(feed.asOf)}
            </p>
          </div>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {open && (
          <>
            <div className="chips rotation-filters" role="group" aria-label="Show">
              {FILTERS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className="chip"
                  aria-pressed={filter === value}
                  onClick={() => {
                    setFilter(value);
                    setSelected(null);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            {themes.length === 0 ? (
              <p className="rotation-empty">
                {feed.themes.some((t) => t.trail?.length) ? "No theme matches this filter." : "The map appears after the next scan."}
              </p>
            ) : (
              <>
                <RotationChart ref={svg} themes={themes} selected={selected} onSelect={setSelected} labels={wide ? "all" : "selected"} />
                <QuadrantLists themes={themes} selected={selected} onSelect={setSelected} />
                {canShare && <ShareActions svg={svg} asOf={feed.asOf} />}
              </>
            )}

            <p className="rotation-foot">
              Across: 1-month return against Nifty 50. Up and down: whether the theme&apos;s strength rose or fell over the week.
              Themes usually turn clockwise: Emerging → Leading → Fading → Lagging. For study, not a recommendation.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function RotationChart({
  ref,
  themes,
  selected,
  onSelect,
  labels,
}: {
  ref: React.Ref<SVGSVGElement>;
  themes: Theme[];
  selected: number | null;
  onSelect: (id: number | null) => void;
  labels: "all" | "selected";
}) {
  const points = themes.flatMap((t) => t.trail ?? []);
  const xs = Math.max(2, ...points.map((p) => Math.abs(p.x))) * 1.1;
  const ys = Math.max(6, ...points.map((p) => Math.abs(p.y))) * 1.1;
  const px = (x: number) => MID + (x / xs) * (MID - PAD);
  const py = (y: number) => MID - (y / ys) * (MID - PAD);
  // Draw the selected theme last, so it sits on top.
  const order = [...themes].sort((a, b) => (a.id === selected ? 1 : 0) - (b.id === selected ? 1 : 0));
  const placed = placeLabels(themes, px, py, selected);

  return (
    <svg
      ref={ref}
      className="rotation-chart"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`Rotation map of ${themes.length} themes over the last 5 weeks`}
      fontFamily={FONT}
    >
      <rect x="0" y="0" width={SIZE} height={SIZE} fill="#ffffff" />
      {QUADRANTS.map((q) => (
        <rect key={q.state} x={q.x} y={q.y} width={MID - PAD + 30} height={MID - PAD + 30} fill={q.fill} />
      ))}
      <line x1={PAD - 30} y1={MID} x2={SIZE - PAD + 30} y2={MID} stroke="#d3d7de" strokeWidth="1" />
      <line x1={MID} y1={PAD - 30} x2={MID} y2={SIZE - PAD + 30} stroke="#d3d7de" strokeWidth="1" />
      {QUADRANTS.map((q) => (
        <text
          key={`${q.state}-label`}
          x={q.anchor === "start" ? PAD - 22 : SIZE - PAD + 22}
          y={q.ty}
          textAnchor={q.anchor}
          fontSize="13"
          fontWeight="700"
          fill={COLOR[q.state]}
          letterSpacing="0.06em"
        >
          {STATE_LABEL[q.state].toUpperCase()}
        </text>
      ))}
      <text x={SIZE - PAD + 22} y={MID - 8} textAnchor="end" fontSize="11" fill="#626a78">
        Beating Nifty →
      </text>
      <text x={MID + 8} y={PAD - 4} fontSize="11" fill="#626a78">
        ↑ Gaining strength
      </text>

      {order.map((t) => {
        const trail = t.trail ?? [];
        const last = trail[trail.length - 1];
        if (!last) return null;
        const color = COLOR[t.state];
        const dim = selected != null && selected !== t.id;
        const opacity = dim ? 0.14 : 1;
        const lx = px(last.x);
        const ly = py(last.y);
        const spot = placed.get(t.id);
        const right = spot?.right ?? lx < SIZE - 150;
        const showLabel = selected === t.id || (labels === "all" && spot != null);
        return (
          <g
            key={t.id}
            opacity={opacity}
            onClick={() => onSelect(selected === t.id ? null : t.id)}
            style={{ cursor: "pointer" }}
          >
            <title>{`${t.name}: ${STATE_LABEL[t.state]} (${STATE_HINT[t.state].toLowerCase()})`}</title>
            {trail.length > 1 && (
              <polyline
                points={trail.map((p) => `${px(p.x)},${py(p.y)}`).join(" ")}
                fill="none"
                stroke={color}
                strokeWidth={selected === t.id ? 2.5 : 1.6}
                strokeOpacity="0.55"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}
            {trail.slice(0, -1).map((p, i) => (
              <circle key={p.d} cx={px(p.x)} cy={py(p.y)} r={2 + i * 0.5} fill={color} fillOpacity={0.25 + i * 0.12} />
            ))}
            <circle cx={lx} cy={ly} r={selected === t.id ? 8 : 6.5} fill={color} stroke="#ffffff" strokeWidth="2" />
            {t.ignition?.on && <circle cx={lx} cy={ly} r={selected === t.id ? 12 : 10.5} fill="none" stroke="#d9730d" strokeWidth="1.5" strokeDasharray="3 2" />}
            {showLabel && (
              <text
                x={right ? lx + 11 : lx - 11}
                y={(spot?.y ?? ly) + 4}
                textAnchor={right ? "start" : "end"}
                fontSize={selected === t.id ? 14 : 12}
                fontWeight={selected === t.id ? 700 : 600}
                fill="#0e1116"
                stroke="#ffffff"
                strokeWidth="3"
                paintOrder="stroke"
              >
                {t.name}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Where each theme's name goes: beside its latest dot, nudged up or down to avoid other names and
 * dots. Names that can't find room are left off (they show when the theme is selected).
 */
function placeLabels(themes: Theme[], px: (x: number) => number, py: (y: number) => number, selected: number | null) {
  type Box = { x1: number; y1: number; x2: number; y2: number };
  const boxes: Box[] = [];
  const out = new Map<number, { y: number; right: boolean }>();
  const dots = themes.flatMap((t) => {
    const last = t.trail?.[t.trail.length - 1];
    return last ? [{ x: px(last.x), y: py(last.y) }] : [];
  });
  const hits = (b: Box) =>
    boxes.some((o) => b.x1 < o.x2 && b.x2 > o.x1 && b.y1 < o.y2 && b.y2 > o.y1) ||
    dots.some((d) => d.x > b.x1 - 4 && d.x < b.x2 + 4 && d.y > b.y1 - 4 && d.y < b.y2 + 4);
  // The selected theme first, then the strongest, so the names that matter most get the room.
  const order = [...themes].sort((a, b) => (b.id === selected ? 1 : 0) - (a.id === selected ? 1 : 0) || b.score - a.score);
  for (const t of order) {
    const last = t.trail?.[t.trail.length - 1];
    if (!last) continue;
    const x = px(last.x);
    const y = py(last.y);
    const width = t.name.length * 6.9 + 4;
    for (const dy of [0, -14, 14, -28, 28]) {
      for (const right of x < SIZE - 150 ? [true, false] : [false, true]) {
        const x1 = right ? x + 10 : x - 10 - width;
        const box = { x1, y1: y + dy - 9, x2: x1 + width, y2: y + dy + 7 };
        if (box.x1 < 4 || box.x2 > SIZE - 4) continue;
        if (!hits(box)) {
          boxes.push(box);
          out.set(t.id, { y: y + dy, right });
          break;
        }
      }
      if (out.has(t.id)) break;
    }
  }
  return out;
}

const LIST_ORDER: ThemeState[] = ["emerging", "leading", "fading", "lagging"];

function QuadrantLists({ themes, selected, onSelect }: { themes: Theme[]; selected: number | null; onSelect: (id: number | null) => void }) {
  return (
    <div className="rotation-lists">
      {LIST_ORDER.map((state) => {
        const list = themes.filter((t) => t.state === state);
        return (
          <section key={state} className="rotation-list" aria-label={STATE_LABEL[state]}>
            <h3>
              <span className={`state-pill state-${state}`}>{STATE_LABEL[state]}</span>
              <span className="rotation-count">{list.length}</span>
            </h3>
            {list.length === 0 ? (
              <p className="rotation-none">None</p>
            ) : (
              <ul>
                {list.map((t) => (
                  <li key={t.id}>
                    <button type="button" aria-pressed={selected === t.id} onClick={() => onSelect(selected === t.id ? null : t.id)}>
                      {t.name}
                      {t.ignition?.on && <span className="rotation-fire" title="Ignition" aria-label="Ignition" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Share image: the map with a header and the disclaimer, as a PNG. */
async function rotationImage(svgEl: SVGSVGElement, asOf: string): Promise<Blob> {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("width", "1000");
  clone.setAttribute("height", "1000");
  const source = new XMLSerializer().serializeToString(clone);
  const url = URL.createObjectURL(new Blob([source], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Couldn't draw the map."));
      el.src = url;
    });
    const W = 1080;
    const H = 1300;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d")!;
    await document.fonts.ready;
    const sans = getComputedStyle(document.body).fontFamily || FONT;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    // Brand mark: the LuxBoom icon.
    ctx.fillStyle = "#227728";
    ctx.beginPath();
    ctx.arc(76, 74, 26, 0, Math.PI * 2);
    ctx.fill();
    const diamond = (r: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(76, 74 - r);
      ctx.lineTo(76 + r, 74);
      ctx.lineTo(76, 74 + r);
      ctx.lineTo(76 - r, 74);
      ctx.closePath();
      ctx.fill();
    };
    diamond(16, "#ffffff");
    diamond(12, "#9c27b0");
    ctx.fillStyle = "#0e1116";
    ctx.font = `700 34px ${sans}`;
    ctx.fillText("LuxBoom", 116, 86);
    ctx.font = `700 46px ${sans}`;
    ctx.fillText("Theme rotation", 48, 170);
    ctx.fillStyle = "#626a78";
    ctx.font = `500 24px ${sans}`;
    ctx.fillText(`NSE themes · last 5 weeks · as of ${shortDate(asOf)}`, 48, 210);
    ctx.drawImage(img, 40, 236, 1000, 1000);
    ctx.fillStyle = "#626a78";
    ctx.font = `500 19px ${sans}`;
    ctx.fillText("Educational example only. Not investment advice or a recommendation. Not registered with SEBI.", 48, 1268);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the image."))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function ShareActions({ svg, asOf }: { svg: React.RefObject<SVGSVGElement | null>; asOf: string }) {
  const [status, setStatus] = useState<"idle" | "working" | "copied" | "error">("idle");
  const fileName = `luxboom-theme-rotation-${asOf}.png`;

  const make = async () => {
    if (!svg.current) throw new Error("No map");
    return rotationImage(svg.current, asOf);
  };

  const run = async (action: "share" | "copy" | "download") => {
    setStatus("working");
    try {
      const blob = await make();
      if (action === "share") {
        const file = new File([blob], fileName, { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file] }).catch(() => undefined);
        } else {
          download(blob);
        }
        setStatus("idle");
      } else if (action === "copy") {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setStatus("copied");
        window.setTimeout(() => setStatus("idle"), 2000);
      } else {
        download(blob);
        setStatus("idle");
      }
    } catch {
      setStatus("error");
    }
  };

  const download = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const canCopy = typeof window !== "undefined" && "ClipboardItem" in window;
  const busy = status === "working";
  return (
    <div className="rotation-share">
      <button type="button" className="button primary" onClick={() => run("share")} disabled={busy}>
        <Share2 size={16} strokeWidth={1.75} aria-hidden="true" />
        {busy ? "Making image…" : "Share image"}
      </button>
      {canCopy && (
        <button type="button" className="button" onClick={() => run("copy")} disabled={busy}>
          {status === "copied" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          <span aria-live="polite">{status === "copied" ? "Copied" : "Copy"}</span>
        </button>
      )}
      <button type="button" className="button" onClick={() => run("download")} disabled={busy}>
        <Download size={16} strokeWidth={1.75} aria-hidden="true" />
        Download
      </button>
      {status === "error" && (
        <p className="form-msg error" role="alert">
          Couldn&apos;t make the image. Try Download instead.
        </p>
      )}
    </div>
  );
}
