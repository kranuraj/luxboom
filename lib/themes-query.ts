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
