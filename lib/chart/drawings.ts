// Each member's drawings per stock: Supabase (chart_drawings; members see only their own), or the
// browser's storage in demo mode.
import { createClient } from "@/lib/supabase/client";
import { cleanDrawings, type SavedDrawing } from "@/components/chart/tools";

const localKey = (exchange: string, symbol: string) => `lb_drawings:${exchange}:${symbol}`;

export async function loadDrawings(demo: boolean, exchange: string, symbol: string): Promise<SavedDrawing[]> {
  if (demo) {
    try {
      return cleanDrawings(JSON.parse(window.localStorage.getItem(localKey(exchange, symbol)) ?? "[]"));
    } catch {
      return [];
    }
  }
  const supabase = createClient();
  const { data, error } = await supabase.from("chart_drawings").select("drawings").eq("exchange", exchange).eq("symbol", symbol).maybeSingle();
  if (error) throw new Error(error.message);
  return cleanDrawings(data?.drawings);
}

export async function saveDrawings(demo: boolean, exchange: string, symbol: string, drawings: SavedDrawing[]): Promise<void> {
  if (demo) {
    try {
      window.localStorage.setItem(localKey(exchange, symbol), JSON.stringify(drawings));
    } catch {
      // Storage full or blocked: drawings stay for this visit only.
    }
    return;
  }
  const supabase = createClient();
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) throw new Error("Signed out");
  const { error } = drawings.length
    ? await supabase
        .from("chart_drawings")
        .upsert({ user_id: userId, exchange, symbol, drawings, updated_at: new Date().toISOString() }, { onConflict: "user_id,exchange,symbol" })
    : await supabase.from("chart_drawings").delete().eq("user_id", userId).eq("exchange", exchange).eq("symbol", symbol);
  if (error) throw new Error(error.message);
}

/** The same drawing whatever order its fields come back in (the database reorders them). */
const keyOf = (d: SavedDrawing) =>
  JSON.stringify(d, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

/**
 * This chart's drawings with what another device changed since `base` (the saved copy this chart last
 * showed): drawings added there are kept, ones deleted there go. Null when nothing changed elsewhere.
 */
export function mergeDrawings(base: SavedDrawing[], mine: SavedDrawing[], theirs: SavedDrawing[]): SavedDrawing[] | null {
  const known = new Set([...base, ...mine].map(keyOf));
  const saved = new Set(theirs.map(keyOf));
  const gone = new Set(base.map(keyOf).filter((k) => !saved.has(k)));
  const added = theirs.filter((d) => !known.has(keyOf(d)));
  const kept = mine.filter((d) => !gone.has(keyOf(d)));
  return added.length || kept.length < mine.length ? [...kept, ...added] : null;
}

/** Saves without undoing another device's changes. Returns the merged list, or null if it is just `mine`. */
export async function saveMerged(demo: boolean, exchange: string, symbol: string, base: SavedDrawing[], mine: SavedDrawing[]): Promise<SavedDrawing[] | null> {
  const merged = mergeDrawings(base, mine, await loadDrawings(demo, exchange, symbol));
  await saveDrawings(demo, exchange, symbol, merged ?? mine);
  return merged;
}
