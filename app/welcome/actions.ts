"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isDemo } from "@/lib/config";
import { checkProfile } from "@/lib/profile-rules";
import { createClient } from "@/lib/supabase/server";

export type ProfileState = { ok: boolean; message: string } | null;

async function save(formData: FormData): Promise<ProfileState> {
  const checked = checkProfile(formData);
  if ("error" in checked) return { ok: false, message: checked.error };
  if (isDemo) return { ok: true, message: "Saved." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_profile", { p_name: checked.name, p_tradingview: checked.tradingview });
  if (error) return { ok: false, message: "Couldn't save your details. Try again in a moment." };
  (await cookies()).delete("lb_access");
  return { ok: true, message: "Saved." };
}

/** First-time details after sign-in; then on to the screener (or the waiting page). */
export async function completeProfile(_: ProfileState, formData: FormData): Promise<ProfileState> {
  const result = await save(formData);
  if (!result?.ok) return result;
  redirect("/");
}

/** Later edits from the profile page or admin. */
export async function updateProfile(_: ProfileState, formData: FormData): Promise<ProfileState> {
  return save(formData);
}

/** After a member replaces their temporary password: re-check their access and open the screener. */
export async function finishSetup() {
  (await cookies()).delete("lb_access");
  redirect("/");
}
