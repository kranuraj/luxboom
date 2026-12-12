"use server";

import { isDemo } from "@/lib/config";
import { describe, parseRule, skipped } from "@/lib/screeners/rules";
import { logEvent } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";

// Admin → Screeners. The criteria are read here on the server; the browser only gets the plain-words
// preview. The scanner runs each switched-on screener after every scan (scanner/screeners.py).

class ActionError extends Error {}

async function requireAdmin() {
  if (isDemo) throw new ActionError("Screeners are off in demo mode.");
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new ActionError("Your session ended. Sign in again.");
  const { data: me } = await supabase.from("profiles").select("is_admin").eq("id", data.user.id).maybeSingle();
  if (!me?.is_admin) {
    await logEvent("admin_denied", { userId: data.user.id }, "Screener action refused: not an admin");
    throw new ActionError("Admins only.");
  }
  return supabase;
}

function failure(e: unknown): string {
  if (e instanceof ActionError) return e.message;
  console.error("screener action:", e);
  return "Something went wrong. Try again in a moment.";
}

export type Preview = { lines: string[]; skipped: string[]; ok: boolean };

/** What LuxBoom understood from the criteria, line by line, and what it couldn't read. */
export async function previewScreener(text: string): Promise<Preview> {
  if (!isDemo) {
    try {
      await requireAdmin();
    } catch (e) {
      return { lines: [], skipped: [failure(e)], ok: false };
    }
  }
  const rule = parseRule(String(text ?? "").slice(0, 4000));
  const lines = describe(rule).filter((l) => !l.startsWith("Skipped"));
  return { lines, skipped: skipped(rule), ok: lines.length > 0 };
}

export async function saveScreener(input: { id?: number; name: string; note: string; text: string; exchange: "NSE" | "BSE" }): Promise<{ ok: boolean; message: string; id?: number }> {
  try {
    const supabase = await requireAdmin();
    const name = String(input.name ?? "").trim().slice(0, 80);
    const note = String(input.note ?? "").trim().slice(0, 300);
    const text = String(input.text ?? "").slice(0, 4000);
    if (!name) throw new ActionError("Give the screener a name.");
    const rule = parseRule(text);
    if (!describe(rule).some((l) => !l.startsWith("Skipped"))) throw new ActionError("LuxBoom couldn't read any of these criteria.");
    const row = { name, note, rule: text, ast: rule, exchange: input.exchange === "BSE" ? "BSE" : "NSE", updated_at: new Date().toISOString() };
    // A new screener's chip goes last on the Scan tab.
    if (!input.id) {
      const { data: last } = await supabase.from("screeners").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
      Object.assign(row, { position: ((last?.position as number | undefined) ?? 0) + 1 });
    }
    const q = input.id ? supabase.from("screeners").update(row).eq("id", input.id).select("id").single() : supabase.from("screeners").insert(row).select("id").single();
    const { data, error } = await q;
    if (error) throw error.code === "23505" ? new ActionError("A screener with this name already exists.") : error;
    return { ok: true, message: "Saved. It shows on the Scan tab after the next scan.", id: data.id as number };
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
}

export async function setScreenerOn(id: number, on: boolean): Promise<{ ok: boolean; message: string }> {
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("screeners").update({ enabled: on }).eq("id", id);
    if (error) throw error;
    return { ok: true, message: on ? "Switched on." : "Switched off." };
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
}

/** Whether members see this scan on their Scan tab (its name and stocks; the rules stay admin-only). */
export async function setScreenerMembers(id: number, on: boolean): Promise<{ ok: boolean; message: string }> {
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("screeners").update({ members: on }).eq("id", id);
    if (error) throw error;
    return { ok: true, message: on ? "Members can see this scan." : "Hidden from members." };
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
}

export async function deleteScreener(id: number): Promise<{ ok: boolean; message: string }> {
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("screeners").delete().eq("id", id).is("builtin", null);
    if (error) throw error;
    return { ok: true, message: "Deleted." };
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
}
