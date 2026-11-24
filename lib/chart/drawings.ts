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
