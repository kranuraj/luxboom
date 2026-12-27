"use client";

import { useCallback, useEffect, useState } from "react";
import { AccessNotice } from "./AccessNotice";
import { todayIST } from "@/lib/dates";

/** Days before the end date when the reminder starts. */
const NOTICE_DAYS = 5;
/** At most once a day, and this many times for one end date. */
const MAX_TIMES = 3;
const KEY = "lb_expiry_note";
const RELOADED = "lb_ended_reload";
/** How often an open, visible page looks again. */
const RECHECK_MS = 15 * 60 * 1000;

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/**
 * A few days before a member's access ends: a small pop-up, at most once a day and three times in all
 * (counted per end date, so a renewal that later nears its end reminds again). Admins never see it.
 * Once the date has passed, an open page loads again so access closes there too.
 */
export function ExpiryReminder() {
  const [note, setNote] = useState<{ date: string; daysLeft: number } | null>(null);
  useEffect(() => {
    let live = true;
    const check = async () => {
      // Loaded here, after the page is up, so pages that need no data don't carry the database library.
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data: s } = await supabase.auth.getSession();
      const id = s.session?.user.id;
      if (!id) return;
      const { data: p } = await supabase.from("profiles").select("expires_at, is_admin").eq("id", id).maybeSingle();
      const end = (p as { expires_at?: string | null; is_admin?: boolean } | null)?.expires_at;
      if (!live || !end || (p as { is_admin?: boolean }).is_admin) return;
      const today = todayIST();
      const left = daysBetween(today, end);
      // Ended while this page was open (or the app was in the background): load it again, so the server
      // closes it and says why. Once a day at most, in case this device's date is ahead.
      if (left < 0) {
        try {
          if (sessionStorage.getItem(RELOADED) === today) return;
          sessionStorage.setItem(RELOADED, today);
        } catch {
          return;
        }
        window.location.reload();
        return;
      }
      if (left > NOTICE_DAYS) return;
      let seen: { date: string; days: string[] } = { date: end, days: [] };
      try {
        const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as typeof seen | null;
        if (raw && raw.date === end && Array.isArray(raw.days)) seen = raw;
      } catch {
        /* storage unavailable: show it this once */
      }
      if (seen.days.includes(today) || seen.days.length >= MAX_TIMES) return;
      try {
        localStorage.setItem(KEY, JSON.stringify({ date: end, days: [...seen.days, today] }));
      } catch {
        /* ignore */
      }
      // A moment after the page has settled, so it never gets in the way of the first look.
      window.setTimeout(() => live && setNote({ date: end, daysLeft: left }), 1500);
    };
    const run = () => {
      if (!document.hidden) void check().catch(() => undefined);
    };
    run();
    document.addEventListener("visibilitychange", run);
    const timer = window.setInterval(run, RECHECK_MS);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", run);
      window.clearInterval(timer);
    };
  }, []);
  const close = useCallback(() => setNote(null), []);
  return note ? <AccessNotice kind="soon" date={note.date} daysLeft={note.daysLeft} onClose={close} /> : null;
}
