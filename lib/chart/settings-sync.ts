// Chart settings follow the member: indicators, styles, tool order, cursor, chart type, panel sizes,
// side list, recent colours… are kept in this browser (localStorage) and copied to their account
// (supabase/chart-settings.sql) when they press "Save view", so every chart they open next, on any
// device, looks the same. Changes not saved last until the page is opened again. Drawings save on their own.
import { createClient } from "@/lib/supabase/client";

/** Everything that is a chart setting (not drawings, not the stock list). */
export const SETTING_KEYS = [
  "lb_chart_prefs",
  "lb_chart_heights",
  "lb_chart_kind",
  "lb_chart_side",
  "lb_recent_colors",
  "lb_tool_order",
  "lb_tool_pins",
  "lb_fav_tools",
  "lb_fav_pos",
  "lb_db_pos",
  "lb_cursor",
  "lb_tool_styles",
  "lb_recent_emoji",
  "lb_chart_split",
  "lb_chart_split_side",
  "lb_chart_split_tf_s",
  "lb_chart_split_tf_m",
] as const;

type Saved = Partial<Record<(typeof SETTING_KEYS)[number], string>>;

let enabled = false;
/** The settings as last saved (or as opened), to tell whether anything changed since. */
let savedJson = "";
let dirty = false;
const listeners = new Set<(dirty: boolean) => void>();
function setDirty(d: boolean) {
  if (d === dirty) return;
  dirty = d;
  for (const f of listeners) f(d);
}
/** Follow whether the view has changes to save. */
export function onViewChange(f: (dirty: boolean) => void): () => void {
  listeners.add(f);
  f(dirty);
  return () => listeners.delete(f);
}

/** Members' settings are saved to their account; the demo keeps them in the browser only. */
export function initSettingsSync(demo: boolean) {
  enabled = !demo;
}

/** Saved (or reset) on this page: newer than what a chart loaded a few minutes ago says. */
let newest: Saved | null = null;

/** The account's settings, written into this browser before the chart reads them. */
export function applySavedSettings(fromServer: unknown) {
  const saved = newest ?? fromServer;
  if (!saved || typeof saved !== "object") return;
  for (const key of SETTING_KEYS) {
    const v = (saved as Saved)[key];
    try {
      // The chart type is a quick switch: the one picked on this device stays, saved or not
      // (re-applying the saved view turned Volume candles back to plain candles on the next chart).
      if (key === "lb_chart_kind" && window.localStorage.getItem(key) !== null) continue;
      // The saved view is the whole view: a setting it doesn't have goes back to the default.
      if (typeof v !== "string" || v.length > 40_000) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, v);
    } catch {
      // private mode
    }
  }
}

function collect(): Saved {
  const out: Saved = {};
  for (const key of SETTING_KEYS) {
    try {
      const v = window.localStorage.getItem(key);
      if (v !== null) out[key] = v;
    } catch {
      // private mode
    }
  }
  return out;
}

async function upload(settings: Saved) {
  const supabase = createClient();
  const { error } = await supabase.from("chart_settings").upsert({ settings, updated_at: new Date().toISOString() });
  // Before supabase/chart-settings.sql is run the table isn't there: settings stay in the browser.
  if (error) console.warn("chart settings not saved to the account:", error.message);
}

/** The view as it is now counts as saved (on opening the chart). */
export function markViewOpened() {
  savedJson = JSON.stringify(collect());
  setDirty(false);
}

/** A setting changed: the Save view button lights up (back off if the change was undone). */
export function markSettingsChanged() {
  if (typeof window === "undefined") return;
  // Settled after the caller's own write.
  window.setTimeout(() => setDirty(JSON.stringify(collect()) !== savedJson), 0);
}

/** "Save view": this browser's settings become the member's view on every chart. */
export async function saveView(): Promise<boolean> {
  const now = collect();
  if (enabled) {
    const supabase = createClient();
    const { error } = await supabase.from("chart_settings").upsert({ settings: now, updated_at: new Date().toISOString() });
    if (error) return false;
    newest = now;
  }
  savedJson = JSON.stringify(now);
  setDirty(false);
  return true;
}

/** Back to LuxBoom's defaults, here and on the account. */
export async function resetSettings() {
  for (const key of SETTING_KEYS) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // private mode
    }
  }
  if (enabled) {
    newest = {};
    await upload({}).catch(() => undefined);
  }
  savedJson = JSON.stringify(collect());
  setDirty(false);
}
