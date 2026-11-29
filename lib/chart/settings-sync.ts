// Chart settings follow the member: indicators, styles, tool order, cursor, chart type, panel sizes,
// side list, recent colours… are kept in this browser (localStorage) and copied to their account
// (supabase/chart-settings.sql), so the next sign-in, on any device, looks the same.
import { createClient } from "@/lib/supabase/client";

/** Everything that is a chart setting (not drawings, not the stock list). */
export const SETTING_KEYS = [
  "lb_chart_prefs",
  "lb_chart_heights",
  "lb_chart_kind",
  "lb_chart_side",
  "lb_recent_colors",
  "lb_tool_order",
  "lb_fav_tools",
  "lb_fav_pos",
  "lb_db_pos",
  "lb_cursor",
  "lb_tool_styles",
  "lb_recent_emoji",
] as const;

type Saved = Partial<Record<(typeof SETTING_KEYS)[number], string>>;

let enabled = false;
let timer: number | null = null;

/** Members' settings are saved to their account; the demo keeps them in the browser only. */
export function initSettingsSync(demo: boolean) {
  enabled = !demo;
}

/** The account's settings, written into this browser before the chart reads them. */
export function applySavedSettings(saved: unknown) {
  if (!saved || typeof saved !== "object") return;
  for (const key of SETTING_KEYS) {
    const v = (saved as Saved)[key];
    if (typeof v !== "string" || v.length > 40_000) continue;
    try {
      window.localStorage.setItem(key, v);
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

/** A setting changed: save them all to the account a moment later (several changes, one save). */
export function markSettingsChanged() {
  if (!enabled) return;
  if (timer) window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    timer = null;
    void upload(collect()).catch(() => undefined);
  }, 1500);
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
  if (enabled) await upload({}).catch(() => undefined);
}
