"use server";

import { revalidatePath } from "next/cache";
import { ALL_EXCHANGES, isDemo } from "@/lib/config";
import { checkPassword, checkUsername, memberEmail, normalizeUsername } from "@/lib/members";
import { checkProfile } from "@/lib/profile-rules";
import { createAdminClient } from "@/lib/supabase/admin";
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

export type MemberState = { ok: boolean; message: string; username?: string; password?: string } | null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const taken = (message: string) => /already|exists|duplicate|registered/i.test(message);

/** Runs an admin-only change; turns failures into a message for the form. */
async function asAdmin(run: () => Promise<MemberState>): Promise<MemberState> {
  try {
    await requireAdmin();
    const result = await run();
    revalidatePath("/admin");
    return result;
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/** Admin login changes never touch admin accounts; those are managed from their own profile. */
async function memberTarget(id: string) {
  if (!UUID.test(id)) throw new Error("Unknown member.");
  const admin = createAdminClient();
  const { data } = await admin.from("profiles").select("is_admin").eq("id", id).maybeSingle();
  if (!data) throw new Error("Unknown member.");
  if (data.is_admin) throw new Error("Admin logins are changed from Your profile.");
  return admin;
}

export async function createMember(_: MemberState, formData: FormData): Promise<MemberState> {
  const username = normalizeUsername(String(formData.get("username") ?? ""));
  const password = String(formData.get("password") ?? "");
  const details = checkProfile(formData);
  if ("error" in details) return { ok: false, message: details.error.replace("your", "their") };
  const { name, tradingview } = details;
  const problem = checkUsername(username) ?? checkPassword(password);
  if (problem) return { ok: false, message: problem };

  return asAdmin(async () => {
    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email: memberEmail(username),
      password,
      email_confirm: true,
      user_metadata: { username },
    });
    if (error || !data.user) {
      return { ok: false, message: error && taken(error.message) ? `The username “${username}” is taken.` : "Couldn't create the member. Try again." };
    }
    // The sign-up trigger has made a pending profile; fill it in and approve it.
    const { error: profileError } = await admin
      .from("profiles")
      .upsert({ id: data.user.id, email: memberEmail(username), username, full_name: name, tradingview_username: tradingview, status: "approved" });
    if (profileError) {
      await admin.auth.admin.deleteUser(data.user.id);
      return { ok: false, message: "Couldn't save the member's details. Run the usernames SQL in Supabase, then try again." };
    }
    return { ok: true, message: `${name} can sign in now.`, username, password };
  });
}

export async function changeUsername(_: MemberState, formData: FormData): Promise<MemberState> {
  const id = String(formData.get("id") ?? "");
  const username = normalizeUsername(String(formData.get("username") ?? ""));
  const problem = checkUsername(username);
  if (problem) return { ok: false, message: problem };

  return asAdmin(async () => {
    const admin = await memberTarget(id);
    const { data: clash } = await admin.from("profiles").select("id").eq("username", username).neq("id", id).maybeSingle();
    if (clash) return { ok: false, message: `The username “${username}” is taken.` };
    const { error } = await admin.auth.admin.updateUserById(id, { email: memberEmail(username), email_confirm: true, user_metadata: { username } });
    if (error) return { ok: false, message: taken(error.message) ? `The username “${username}” is taken.` : "Couldn't change the username. Try again." };
    await admin.from("profiles").update({ username, email: memberEmail(username) }).eq("id", id);
    return { ok: true, message: `Username changed to ${username}. Their password stays the same.`, username };
  });
}

export async function resetPassword(_: MemberState, formData: FormData): Promise<MemberState> {
  const id = String(formData.get("id") ?? "");
  const password = String(formData.get("password") ?? "");
  const problem = checkPassword(password);
  if (problem) return { ok: false, message: problem };

  return asAdmin(async () => {
    const admin = await memberTarget(id);
    const { error } = await admin.auth.admin.updateUserById(id, { password });
    if (error) return { ok: false, message: "Couldn't set the password. Try again." };
    return { ok: true, message: "New password set.", password };
  });
}
