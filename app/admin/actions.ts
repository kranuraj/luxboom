"use server";

import { revalidatePath } from "next/cache";
import { isDemo } from "@/lib/config";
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
