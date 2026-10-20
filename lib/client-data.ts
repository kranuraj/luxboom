"use client";

import { DEFAULT_LOOKBACK_DAYS, parseExchanges } from "@/lib/config";
import { addDays, todayIST } from "@/lib/dates";
import { sampleMeta, samplePeople, sampleRows } from "@/lib/sample";
import { displayLogin } from "@/lib/members";
import { fetchExchange } from "@/lib/signals-query";
import { createClient } from "@/lib/supabase/client";
import type { Exchange, FeedMeta, Person, SignalRow, Viewer } from "@/lib/types";

export type Feed = { rows: SignalRow[]; meta: FeedMeta | null; at: number };
export type Me = { viewer: Viewer | null; isAdmin: boolean; lookbackDays: number; exchanges: Exchange[] };

// Kept for the life of the browser tab, so moving between pages (admin → screener) is instant.
export const cache: { me?: Me; feeds: Partial<Record<Exchange, Feed>>; people?: Person[] } = { feeds: {} };

/** Data newer than this is shown without reloading in the background. */
export const FRESH_MS = 2 * 60 * 1000;

export async function loadMe(demo: boolean): Promise<Me> {
  if (demo) {
    return { viewer: { id: "demo", name: "Demo", email: null }, isAdmin: true, lookbackDays: DEFAULT_LOOKBACK_DAYS, exchanges: parseExchanges(null) };
  }

  const supabase = createClient();
  // The session is read from the browser; no network trip.
  const { data: session } = await supabase.auth.getSession();
  const user = session.session?.user;

  const profileQuery = async () => {
    if (!user) return null;
    const full = await supabase.from("profiles").select("is_admin, full_name").eq("id", user.id).maybeSingle();
    if (!full.error) return full.data as { is_admin: boolean; full_name: string | null } | null;
    const basic = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
    return basic.data ? { is_admin: Boolean(basic.data.is_admin), full_name: null } : null;
  };

  const [profile, settings] = await Promise.all([
    profileQuery(),
    supabase.from("settings").select("key, value").in("key", ["lookback_days", "exchanges"]),
  ]);

  const setting = (key: string) => settings.data?.find((s) => s.key === key)?.value;
  const days = Number(setting("lookback_days"));
  return {
    viewer: user ? { id: user.id, name: profile?.full_name ?? null, email: displayLogin(user.email, user.user_metadata) } : null,
    isAdmin: Boolean(profile?.is_admin),
    lookbackDays: Number.isFinite(days) && days > 0 ? days : DEFAULT_LOOKBACK_DAYS,
    exchanges: parseExchanges(setting("exchanges")),
  };
}

export async function loadFeed(demo: boolean, exchange: Exchange, lookbackDays: number): Promise<Feed> {
  if (demo) return { rows: sampleRows(exchange, lookbackDays), meta: sampleMeta(), at: Date.now() };
  const since = addDays(todayIST(), -lookbackDays);
  const { rows, meta } = await fetchExchange(createClient(), exchange, since);
  return { rows, meta, at: Date.now() };
}

/** Everyone's profile, for the admin. The database only returns all rows to admins. */
export async function loadPeople(demo: boolean): Promise<Person[]> {
  if (demo) return samplePeople();
  const { data, error } = await createClient().from("profiles").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((p) => ({
    username: null,
    expires_at: null,
    full_name: null,
    tradingview_username: null,
    ...p,
  })) as Person[];
}
