"use server";

import { revalidatePath } from "next/cache";
import { ALL_EXCHANGES, isDemo } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

type Status = "pending" | "approved" | "removed";

async function requireAdmin() {
  if (isDemo) throw new Error("Admin actions are off in demo mode.");
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Not signed in.");
  const { data: me } = await supabase.from("profiles").select("is_admin").eq("id", data.user.id).maybeSingle();
  if (!me?.is_admin) throw new Error("Admins only.");
  return supabase;
}

export async function setStatus(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "") as Status;
  if (!id || !["pending", "approved", "removed"].includes(status)) return;
  const supabase = await requireAdmin();
  await supabase.from("profiles").update({ status }).eq("id", id).eq("is_admin", false);
  revalidatePath("/admin");
}

export async function saveLookback(_: unknown, formData: FormData): Promise<{ ok: boolean; message: string }> {
  const days = Math.round(Number(formData.get("days")));
  if (!Number.isFinite(days) || days < 7 || days > 365) {
    return { ok: false, message: "Enter a number of days between 7 and 365." };
  }
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("settings").upsert({ key: "lookback_days", value: days });
    if (error) return { ok: false, message: "Couldn't save. Try again." };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: `Saved. Members now see the last ${days} days.` };
}

export async function saveExchanges(_: unknown, formData: FormData): Promise<{ ok: boolean; message: string }> {
  const on = ALL_EXCHANGES.filter((ex) => formData.get(ex) === "on");
  if (on.length === 0) return { ok: false, message: "Keep at least one exchange on." };
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("settings").upsert({ key: "exchanges", value: on });
    if (error) return { ok: false, message: "Couldn't save. Run the exchanges SQL in Supabase first, then try again." };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: on.length === 2 ? "Saved. Members see NSE and BSE." : `Saved. Members see ${on[0]} only.` };
}
