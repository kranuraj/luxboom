// Split view (desktop): the chart page shows a second chart of the same stock in the other timeframe
// (weekly | daily). The second one is a bare chart in a frame of this site; one tool rail, one watch
// list and one header (the page's own) drive both. The two talk over a BroadcastChannel.

export type SplitMsg =
  /** Crosshair at the bar starting `ts` (the next bar starts `next`), at `price`; null when it leaves. */
  | { t: "x"; from: string; ts: number; next: number; price: number | null }
  | { t: "x"; from: string; ts: null }
  | { t: "draw"; from: string; ex: string; sym: string; list: unknown[] }
  | { t: "stock"; from: string; ex: string; sym: string }
  /** The drawing tool picked on either side (null: none), so the shared tool rail works on both. */
  | { t: "tool"; from: string; id: string | null }
  /** The bare side was clicked: the top timeframe buttons now change it. */
  | { t: "focus"; from: string }
  /** To the bare side: whether it is the active one now. */
  | { t: "active"; from: string; on: boolean }
  /** The bare side's chart is drawn. */
  | { t: "ready"; from: string };

/** This chart's split id, when it is one side of a split view (?pane=<id>). */
export function splitPaneId(): string | null {
  if (typeof window === "undefined" || window.self === window.top) return null;
  const id = new URLSearchParams(window.location.search).get("pane");
  return id && /^[a-z0-9]{4,20}$/i.test(id) ? id : null;
}

export function openSplitChannel(id: string): BroadcastChannel | null {
  return typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(`lb-split-${id}`);
}

/** The bar in `times` (ascending) that holds the moment [ts, next): the last one starting before `next`. */
export function matchBar(times: number[], ts: number, next: number): number {
  let lo = 0;
  let hi = times.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] < next) (ans = mid), (lo = mid + 1);
    else hi = mid - 1;
  }
  // Nothing in range (before the first bar): none.
  return ans >= 0 && (ans === times.length - 1 || times[ans + 1] > ts) ? ans : -1;
}

/** A message before it is stamped with its sender. */
export type SplitOut = SplitMsg extends infer M ? (M extends unknown ? Omit<M, "from"> : never) : never;
