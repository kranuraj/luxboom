"use client";

import { sampleThemes } from "@/lib/sample-themes";
import { createClient } from "@/lib/supabase/client";
import type { ThemeFeed } from "@/lib/themes";

/** The latest theme readings (NSE), or null before the first scan has written any. */
export async function fetchThemes(demo: boolean): Promise<ThemeFeed | null> {
  if (demo) return sampleThemes();
  const { data, error } = await createClient().from("theme_feed").select("data, updated_at").eq("exchange", "NSE").maybeSingle();
  if (error) throw error;
  if (!data?.data) return null;
  const feed = data.data as ThemeFeed;
  return { ...feed, updatedAt: feed.updatedAt ?? data.updated_at, themes: Array.isArray(feed.themes) ? feed.themes : [] };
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
