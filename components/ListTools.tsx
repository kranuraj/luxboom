"use client";

import { Check, Columns3Cog, ListFilter, X } from "lucide-react";
import { useBackCloses } from "@/lib/back";
import { shortDate } from "@/lib/dates";
import { createContext, type CSSProperties, type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import "./list-tools.css";

// Shared by every stock list: its filters (on a computer in the row itself, on a phone behind one Filters
// button with the ones in use beside it) and a Columns button.

const PHONE = "(max-width: 759px)";
const watchPhone = (cb: () => void) => {
  const m = window.matchMedia(PHONE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const usePhone = () => useSyncExternalStore(watchPhone, () => window.matchMedia(PHONE).matches, () => false);

/** A button whose panel hangs under it on a computer, and slides up from the bottom on a phone. */
function Panel({ button, label, title, active, wait, foot, children }: { button: ReactNode; label?: string; title: string; active?: boolean; /** Not yet known whether a computer needs it: only phones show it. */ wait?: boolean; foot?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const opener = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const phone = usePhone();
  const width = 380;

  const place = useCallback(() => {
    const r = opener.current?.getBoundingClientRect();
    if (!r) return;
    // Under its button, scrolling inside if it is long; higher only when that would leave it a sliver.
    const body = panel.current?.querySelector(".lt-body");
    const height = panel.current && body ? Math.min(340, panel.current.offsetHeight + body.scrollHeight - body.clientHeight) : 0;
    setPos({ top: Math.max(8, Math.min(r.bottom + 6, window.innerHeight - height - 12)), left: Math.max(8, Math.min(r.left, document.documentElement.clientWidth - width - 8)) });
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    opener.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!open) return;
    place();
    panel.current?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !opener.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      // A menu open inside the panel closes first.
      if (e.key === "Escape" && !panel.current?.querySelector(".chip-popover")) close();
    };
    // The list behind gets shorter as filters are picked, which can move the page: stay with the button.
    const follow = (e: Event) => {
      if (!(e.target instanceof Node && panel.current?.contains(e.target))) place();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    // The page above still filling in moves the button too.
    const grows = new ResizeObserver(() => place());
    grows.observe(document.body);
    window.addEventListener("scroll", follow, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      grows.disconnect();
      window.removeEventListener("scroll", follow, true);
    };
  }, [open, close, place]);

  useBackCloses("filters", open, close);

  return (
    <>
      <button
        ref={opener}
        type="button"
        className="chip lt-open"
        data-on={active || undefined}
        data-wait={wait || undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        title={title}
        onClick={() => {
          place();
          setOpen((o) => !o);
        }}
      >
        {button}
      </button>
      {open &&
        createPortal(
          <>
            {phone && <div className="lt-shade" aria-hidden="true" />}
            <div
              ref={panel}
              className="lt-panel"
              role="dialog"
              aria-label={title}
              tabIndex={-1}
              style={phone ? undefined : { top: pos.top, left: pos.left, width, maxHeight: `calc(100dvh - ${Math.round(pos.top)}px - 12px)` }}
            >
              <div className="lt-head">
                <strong>{title}</strong>
                <button type="button" className="lt-close" aria-label={`Close ${title.toLowerCase()}`} onClick={close}>
                  <X size={18} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              <div className="lt-body">{children}</div>
              <div className="lt-foot">
                {foot}
                <button type="button" className="button primary" onClick={close}>
                  Done
                </button>
              </div>
            </div>
          </>,
          document.body,
        )}
    </>
  );
}

// ── Filters ──

/** A filter in use: shown beside the Filters button, removed by a tap. */
export type ActiveFilter = { key: string; label: string; clear: () => void };
/** The ones that are on, from [on, label, clear] rows. */
export const activeFilters = (rows: [on: unknown, label: string, clear: () => void][]): ActiveFilter[] =>
  rows.filter(([on]) => Boolean(on)).map(([, label, clear]) => ({ key: label, label, clear }));

export function FilterPanel({ active, found, onClear, children }: { active: ActiveFilter[]; /** How many stocks match now. */ found?: number; onClear: () => void; children: ReactNode }) {
  const n = active.length;
  const phone = usePhone();
  const { strip, more, behind } = useStrip(!phone);
  const all = phone || more === null;
  const count = all ? n : behind;
  const panel = (
    <Panel
      title="Filters"
      active={count > 0}
      wait={!phone && more === null}
      button={
        <>
          <ListFilter size={15} strokeWidth={2} aria-hidden="true" />
          <span className="lt-name">{all ? "Filters" : "More"}</span>
          {count > 0 && (
            <>
              <span className="sr-only">{count} on</span>
              <span className="lt-count" aria-hidden="true">
                {count}
              </span>
            </>
          )}
        </>
      }
      foot={
        <>
          <button type="button" className="lt-clear" disabled={!n} onClick={onClear}>
            Clear all
          </button>
          {found != null && (
            <span className="lt-found" role="status">
              {found.toLocaleString("en-IN")} {found === 1 ? "stock" : "stocks"}
            </span>
          )}
        </>
      }
    >
      {children}
    </Panel>
  );
  return (
    <>
      {!phone && (
        <div ref={strip} className="lt-strip">
          <InStrip.Provider value>{children}</InStrip.Provider>
        </div>
      )}
      {(phone || more !== false) && panel}
      {!phone && n > 0 && (
        <button type="button" className="chip lt-wipe" aria-label="Clear all filters" title="Clear all filters" onClick={onClear}>
          <X size={15} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </>
  );
}

/** True for filters shown in the row itself, on a computer: shorter, their hints as tooltips. */
const InStrip = createContext(false);
export const useInStrip = () => useContext(InStrip);

/**
 * A computer's filters, always on one line. The ones that don't fit wrap out of sight; they are switched
 * off there and a More button opens them all. `more`: whether it is needed (null until measured);
 * `behind`: how many of the hidden ones are in use.
 */
function useStrip(on: boolean) {
  const strip = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ more: boolean | null; behind: number }>({ more: null, behind: 0 });
  const measure = useCallback(() => {
    const box = strip.current;
    if (!box?.clientWidth) return;
    const items = [...box.querySelectorAll<HTMLElement>(".chip")];
    const gap = parseFloat(getComputedStyle(box).columnGap) || 0;
    // Widths as laid out: a pressed button is drawn a little smaller.
    // The room with and without the More button is the same sum, so the button never flips on and off.
    const opener = box.parentElement?.querySelector<HTMLElement>(":scope > .lt-open:not([aria-label])");
    const room = box.getBoundingClientRect().width + (opener?.offsetWidth ? opener.offsetWidth + gap : 0);
    const need = items.reduce((w, i) => w + parseFloat(getComputedStyle(i).width) + gap, -gap);
    const top = items[0]?.offsetTop ?? 0;
    let behind = 0;
    for (const i of items) {
      const hidden = i.offsetTop > top + 8;
      i.inert = hidden;
      if (hidden && (i.getAttribute("aria-pressed") === "true" || i.dataset.active === "true")) behind++;
    }
    const more = need > room + 0.5;
    setState((s) => (s.more === more && s.behind === behind ? s : { more, behind }));
  }, []);
  // After every change: a menu's chip grows with its choice.
  useLayoutEffect(measure);
  useEffect(() => {
    const box = strip.current;
    if (!on || !box) return;
    const sizes = new ResizeObserver(measure);
    sizes.observe(box);
    document.fonts?.ready.then(measure);
    return () => sizes.disconnect();
  }, [on, measure]);
  return { strip, ...state };
}

/** Phones: the filters in use, last in the row: a tap takes one off. (On a computer each filter shows it itself.) */
export function ActiveFilters({ active }: { active: ActiveFilter[] }) {
  return (
    <>
      {active.map((f) => (
        <button key={f.key} type="button" className="lt-active" aria-label={`Remove filter: ${f.label}`} title="Remove this filter" onClick={f.clear}>
          {f.label}
          <X size={13} strokeWidth={2.25} aria-hidden="true" />
        </button>
      ))}
    </>
  );
}

export function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="lt-group" role="group" aria-label={title}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

/** Chips and menus side by side in a group; a menu opens in place, under its chip. */
export const FilterRow = ({ children }: { children: ReactNode }) => <div className="lt-row">{children}</div>;

/** One on / off filter, with what it means. */
export function FilterToggle({ label, name, hint, on, onChange }: { label: string; /** For screen readers in the row, where the label is all there is. */ name?: string; hint?: string; on: boolean; onChange: () => void }) {
  if (useInStrip())
    return (
      <button type="button" className="chip" aria-pressed={on} aria-label={name ?? label} title={hint} onClick={onChange}>
        {label}
      </button>
    );
  // Read out as it is written: the label, then what it means.
  return (
    <button type="button" className="lt-toggle" aria-pressed={on} onClick={onChange}>
      <span className="lt-box" aria-hidden="true">
        {on && <Check size={13} strokeWidth={3} />}
      </span>
      <span className="lt-text">
        <strong>{label}</strong> {hint && <small>{hint}</small>}
      </span>
    </button>
  );
}

// ── Columns ──

export type ListColumn<K extends string = string> = {
  key: K;
  label: string;
  /** What it shows, for the Columns menu, when the label alone doesn't say. */
  hint?: string;
  /** Pixels on a computer, and on a phone. */
  w: number;
  pw: number;
  /** Shown until the member chooses otherwise: on a computer, on a phone. */
  usual?: boolean;
  phone?: boolean;
};

const MARK = 34;
const PHONE_MARK = 32;
/** Stock: at least this wide; on a computer it takes some of what's left over. */
const STOCK = { min: 150, max: 230, phone: 118, phoneScroll: 144 };

const saved = (id: string): string[] | null => {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(`lb_cols_${id}`) ?? "null");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : null;
  } catch {
    return null; // private mode, or not ours: the usual columns
  }
};

/** The room a list has: the page between its side margins; on phones the whole screen. */
function useRoom(phone: boolean) {
  const [room, setRoom] = useState(phone ? 390 : 1200);
  useEffect(() => {
    const measure = () => {
      const page = document.querySelector<HTMLElement>("main.wrap");
      if (phone || !page) return setRoom(document.documentElement.clientWidth);
      const s = getComputedStyle(page);
      setRoom(page.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [phone]);
  return room;
}

/**
 * Which columns a list shows. Every column can be had: each member picks theirs, once for computers and
 * once for phones, kept on this device. `sorted`: the column the list is sorted by, always shown.
 */
export function useListColumns<K extends string>(id: string, all: ListColumn<K>[], { sorted, onHide, must = [], open = true }: { sorted?: string | null; onHide?: (key: K) => void; /** Shown whatever was picked (a filter reads them). */ must?: string[]; /** The arrow at the end of each row. */ open?: boolean } = {}) {
  const phone = usePhone();
  const room = useRoom(phone);
  const store = `${id}${phone ? "_phone" : ""}`;
  const [picked, setPicked] = useState<Record<string, string[] | null>>({});
  const chosen = store in picked ? picked[store] : typeof window === "undefined" ? null : saved(store);
  const usual = (c: ListColumn<K>) => Boolean(phone ? c.phone : c.usual);
  const on = new Set<K>(all.filter((c) => c.key === sorted || must.includes(c.key) || (chosen ? chosen.includes(c.key) : usual(c))).map((c) => c.key));

  const save = (keys: K[] | null) => {
    setPicked((p) => ({ ...p, [store]: keys }));
    try {
      if (keys) window.localStorage.setItem(`lb_cols_${store}`, JSON.stringify(keys));
      else window.localStorage.removeItem(`lb_cols_${store}`);
    } catch {
      // private mode: kept until the page is reloaded
    }
    if (sorted && keys && !keys.includes(sorted as K)) onHide?.(sorted as K);
  };

  const shown = all.filter((c) => on.has(c.key));
  const rest = (phone ? PHONE_MARK + 10 : MARK + (open ? 28 : 8)) + shown.reduce((n, c) => n + (phone ? c.pw : c.w), 0);
  const fits = rest + (phone ? STOCK.phone : STOCK.min) <= room;
  const stock = phone ? (fits ? undefined : STOCK.phoneScroll) : Math.max(STOCK.min, Math.min(STOCK.max, room - rest));
  const total = rest + (stock ?? STOCK.phone);
  const cols = (
    <colgroup>
      <col style={{ width: phone ? PHONE_MARK : MARK }} />
      <col style={stock ? { width: stock } : undefined} />
      {shown.map((c, i) => (
        // On phones the last column also holds the screen's edge margin.
        <col key={c.key} style={{ width: phone ? c.pw + (i === shown.length - 1 ? 10 : 0) : c.w }} />
      ))}
      {open && <col style={{ width: phone ? 0 : 28 }} />}
    </colgroup>
  );

  const button = (
    <Panel
      title="Columns"
      label="Columns"
      button={
        <>
          <Columns3Cog size={15} strokeWidth={2} aria-hidden="true" />
          <span className="lt-word">Columns</span>
        </>
      }
      foot={
        <>
          <button type="button" className="lt-clear" disabled={shown.length === all.length} onClick={() => save(all.map((c) => c.key))}>
            Show all
          </button>
          <button type="button" className="lt-clear" disabled={!chosen} onClick={() => save(null)}>
            Reset
          </button>
        </>
      }
    >
      <div className="lt-cols" role="group" aria-label="Columns to show">
        {all.map((c) => (
          <FilterToggle key={c.key} label={c.label} hint={c.hint} on={on.has(c.key)} onChange={() => save(all.filter((x) => (x.key === c.key ? !on.has(c.key) : on.has(x.key))).map((x) => x.key))} />
        ))}
      </div>
    </Panel>
  );

  /** Shows or hides several at once. */
  const setMany = (keys: K[], show: boolean) => save(all.filter((c) => (keys.includes(c.key) ? show : on.has(c.key))).map((c) => c.key));
  const style: CSSProperties = { width: fits ? "100%" : total };
  return { on, setMany, cols, button, style, /** Wider than the page: scrolls sideways in its own box. */ wide: !fits || undefined, /** Cells in a full row, for the day headings. */ span: shown.length + 2 + (open && !phone ? 1 : 0) };
}

/** Under the ticker: its theme, and a mark for a recent IPO. Nothing when it has neither. */
export function StockSub({ listed, tag }: { listed?: string | null; tag?: ReactNode }) {
  return (
    <span className="stock-sub">
      {listed && (
        <span className="ipo" title={`Listed ${shortDate(listed)}`}>
          IPO
        </span>
      )}
      {tag}
    </span>
  );
}
