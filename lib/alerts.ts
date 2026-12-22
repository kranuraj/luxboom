"use client";

// Members' alerts (supabase/alerts.sql), TradingView's way. The browser reads and changes the member's
// own rows directly (the database only allows their own, and at most 50 active). The demo keeps them
// in this browser. The scan checks them (scanner/alerts.py) and writes the log.

import { createClient } from "@/lib/supabase/client";

export type AlertCondition =
  | "crossing" | "crossing_up" | "crossing_down" | "greater" | "less"
  | "entering" | "exiting" | "inside" | "outside"
  | "moving_up" | "moving_down" | "moving_up_pct" | "moving_down_pct";

export type Level = { type: "value"; value: number } | { type: "line"; t1: number; v1: number; t2: number; v2: number } | { type: "ema"; period: number };
export type AlertTarget = Level | { type: "channel"; upper: Level; lower: Level } | { type: "move"; amount: number; bars: number };

export type Alert = {
  id: string;
  scope: "stock" | "watchlist";
  exchange: string | null;
  symbol: string | null;
  condition: AlertCondition;
  target: AlertTarget;
  trigger: "once" | "daily";
  expires_at: string | null;
  message: string | null;
  drawing_key: string | null;
  active: boolean;
  last_fired: string | null;
  created_at: string;
};
export type AlertLog = { id: number; alert_id: string | null; exchange: string; symbol: string; message: string; price: number | null; fired_at: string; seen: boolean };

export const MAX_ALERTS = 50;

export const CONDITIONS: { id: AlertCondition; label: string; kind: "level" | "channel" | "move" }[] = [
  { id: "crossing", label: "Crossing", kind: "level" },
  { id: "crossing_up", label: "Crossing up", kind: "level" },
  { id: "crossing_down", label: "Crossing down", kind: "level" },
  { id: "greater", label: "Greater than", kind: "level" },
  { id: "less", label: "Less than", kind: "level" },
  { id: "entering", label: "Entering channel", kind: "channel" },
  { id: "exiting", label: "Exiting channel", kind: "channel" },
  { id: "inside", label: "Inside channel", kind: "channel" },
  { id: "outside", label: "Outside channel", kind: "channel" },
  { id: "moving_up", label: "Moving up", kind: "move" },
  { id: "moving_down", label: "Moving down", kind: "move" },
  { id: "moving_up_pct", label: "Moving up %", kind: "move" },
  { id: "moving_down_pct", label: "Moving down %", kind: "move" },
];
export const conditionKind = (c: AlertCondition) => CONDITIONS.find((x) => x.id === c)?.kind ?? "level";

const levelText = (l: Level) => (l.type === "value" ? l.value.toLocaleString("en-IN", { maximumFractionDigits: 4 }) : l.type === "ema" ? `EMA ${l.period}` : "Trend line");
/** "RELIANCE Crossing up 1,350.00", "Watch list Moving up 5% in 3 days". */
export function describe(a: Pick<Alert, "scope" | "symbol" | "condition" | "target">): string {
  const who = a.scope === "watchlist" ? "Watch list" : a.symbol ?? "";
  const cond = (CONDITIONS.find((x) => x.id === a.condition)?.label ?? a.condition).replace(" %", "");
  const t = a.target;
  const what =
    t.type === "channel" ? `${levelText(t.lower)} – ${levelText(t.upper)}` : t.type === "move" ? `${t.amount}${a.condition.endsWith("_pct") ? "%" : ""} in ${t.bars} day${t.bars > 1 ? "s" : ""}` : levelText(t);
  return `${who} ${cond} ${what}`;
}

// ── Storage: Supabase for members, this browser for the demo ──
const DEMO_KEY = "lb_demo_alerts";
const DEMO_LOG = "lb_demo_alert_log";
const readDemo = <T,>(k: string): T[] => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "[]") as T[];
  } catch {
    return [];
  }
};
const writeDemo = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    // private mode
  }
};

export async function listAlerts(demo: boolean): Promise<Alert[]> {
  if (demo) return readDemo<Alert>(DEMO_KEY);
  const { data, error } = await createClient().from("alerts").select("*").order("created_at", { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []) as Alert[];
}

/** The stock's latest stored close (what the scan compares with), so only crossings after now count. */
async function latestClose(exchange: string | null, symbol: string | null): Promise<number | null> {
  if (!exchange || !symbol) return null;
  const { data } = await createClient().from("chart_candles").select("close").eq("exchange", exchange).eq("symbol", symbol).order("period", { ascending: false }).limit(2);
  for (const row of (data ?? []) as { close: (number | null)[] }[]) {
    const c = row.close.filter((v) => v !== null).at(-1);
    if (c != null) return Number(c);
  }
  return null;
}

export type AlertInput = Omit<Alert, "id" | "active" | "last_fired" | "created_at"> & { active?: boolean };

/** Saves a new alert (id undefined) or changes one. Refused past 50 active ones. */
export async function saveAlert(demo: boolean, input: AlertInput, id?: string): Promise<Alert> {
  if (demo) {
    const all = readDemo<Alert>(DEMO_KEY);
    const active = all.filter((a) => a.active && a.id !== id).length;
    if ((input.active ?? true) && active >= MAX_ALERTS) throw new Error(`Alert limit reached (${MAX_ALERTS} active alerts)`);
    const old = all.find((a) => a.id === id);
    const a: Alert = { ...(old ?? { id: crypto.randomUUID(), last_fired: null, created_at: new Date().toISOString() }), ...input, active: input.active ?? true } as Alert;
    writeDemo(DEMO_KEY, old ? all.map((x) => (x.id === id ? a : x)) : [a, ...all]);
    return a;
  }
  // A changed alert starts afresh from today's price: it may go off again.
  const row = { ...input, active: input.active ?? true, last_price: await latestClose(input.exchange, input.symbol) };
  const db = createClient().from("alerts");
  const { data, error } = await (id ? db.update(row).eq("id", id) : db.insert(row)).select("*").single();
  if (error) throw new Error(/limit/i.test(error.message) ? `Alert limit reached (${MAX_ALERTS} active alerts)` : "Couldn't save the alert. Try again.");
  return data as Alert;
}

export async function setAlertActive(demo: boolean, { id, exchange, symbol }: Pick<Alert, "id" | "exchange" | "symbol">, active: boolean): Promise<void> {
  if (demo) {
    const all = readDemo<Alert>(DEMO_KEY);
    if (active && all.filter((a) => a.active).length >= MAX_ALERTS) throw new Error(`Alert limit reached (${MAX_ALERTS} active alerts)`);
    writeDemo(DEMO_KEY, all.map((a) => (a.id === id ? { ...a, active } : a)));
    return;
  }
  const { error } = await createClient().from("alerts").update({ active, ...(active ? { last_price: await latestClose(exchange, symbol) } : {}) }).eq("id", id);
  if (error) throw new Error(/limit/i.test(error.message) ? `Alert limit reached (${MAX_ALERTS} active alerts)` : "Couldn't change the alert.");
}

export async function deleteAlert(demo: boolean, id: string): Promise<void> {
  if (demo) return writeDemo(DEMO_KEY, readDemo<Alert>(DEMO_KEY).filter((a) => a.id !== id));
  const { error } = await createClient().from("alerts").delete().eq("id", id);
  if (error) throw new Error("Couldn't delete the alert.");
}

export async function listLog(demo: boolean): Promise<AlertLog[]> {
  if (demo) return readDemo<AlertLog>(DEMO_LOG);
  const { data, error } = await createClient().from("alert_log").select("id, alert_id, exchange, symbol, message, price, fired_at, seen").order("fired_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as AlertLog[];
}

export async function markSeen(demo: boolean, ids: number[]): Promise<void> {
  if (!ids.length) return;
  if (demo) return writeDemo(DEMO_LOG, readDemo<AlertLog>(DEMO_LOG).map((l) => (ids.includes(l.id) ? { ...l, seen: true } : l)));
  await createClient().from("alert_log").update({ seen: true }).in("id", ids);
}

export async function clearLog(demo: boolean, id?: number): Promise<void> {
  if (demo) return writeDemo(DEMO_LOG, id === undefined ? [] : readDemo<AlertLog>(DEMO_LOG).filter((l) => l.id !== id));
  const q = createClient().from("alert_log").delete();
  await (id === undefined ? q.gte("id", 0) : q.eq("id", id));
}
