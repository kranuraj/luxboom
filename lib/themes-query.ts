"use client";

import { cacheGet, cacheSet } from "@/lib/local-cache";
import { sampleThemes } from "@/lib/sample-themes";
import { createClient } from "@/lib/supabase/client";
import type { ThemeFeed } from "@/lib/themes";

/** The latest theme readings (NSE), or null before the first scan has written any. */
export async function fetchThemes(demo: boolean): Promise<ThemeFeed | null> {
  if (demo) return sampleThemes();
  const supabase = createClient();
  const table = () => supabase.from("theme_feed");
  // If no scan has run since this device last downloaded the readings, use that copy: one tiny request
  // instead of the whole thing. Kept per member, and cleared on sign-out.
  const { data: auth } = await supabase.auth.getSession();
  const user = auth.session?.user.id;
  const key = user ? `themes:${user}` : null;
  const hit = key ? await cacheGet<{ stamp: string; feed: ThemeFeed }>(key) : null;
  if (hit) {
    // Refused or empty for someone who may no longer see themes: the stored copy is then not used.
    const { data: now } = await table().select("updated_at").eq("exchange", "NSE").maybeSingle();
    if (now?.updated_at === hit.stamp) return hit.feed;
  }
  const { data, error } = await table().select("data, updated_at").eq("exchange", "NSE").maybeSingle();
  if (error) throw error;
  if (!data?.data) return null;
  const raw = data.data as ThemeFeed;
  const feed = { ...raw, updatedAt: raw.updatedAt ?? data.updated_at, themes: Array.isArray(raw.themes) ? raw.themes : [] };
  if (key) void cacheSet(key, { stamp: data.updated_at as string, feed });
  return feed;
}

export type MoodPoint = { day: string; score: number; zone: string };

/** The market mood on each of the last `days` sessions (theme_history), oldest first. */
export async function fetchMoodHistory(demo: boolean, days = 14): Promise<MoodPoint[]> {
  if (demo) {
    const base = Date.UTC(2026, 10, 20);
    return Array.from({ length: days }, (_, i) => {
      const score = Math.round(52 + 18 * Math.sin(i / 3) + i);
      const day = new Date(base - (days - 1 - i) * 86_400_000 * 1.4).toISOString().slice(0, 10);
      return { day, score, zone: score >= 70 ? "Extreme greed" : score >= 50 ? "Greed" : score >= 30 ? "Fear" : "Extreme fear" };
    });
  }
  const { data, error } = await createClient()
    .from("theme_history")
    .select("day, data->mood")
    .eq("exchange", "NSE")
    .order("day", { ascending: false })
    .limit(days);
  if (error) return [];
  return ((data ?? []) as { day: string; mood: { score: number; zone: string } | null }[])
    .filter((r) => r.mood && typeof r.mood.score === "number")
    .map((r) => ({ day: r.day, score: r.mood!.score, zone: r.mood!.zone }))
    .reverse();
}
