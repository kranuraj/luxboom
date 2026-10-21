"use server";

import { revalidatePath } from "next/cache";
import { ALL_EXCHANGES, isDemo } from "@/lib/config";
import { checkPassword, checkUsername, memberEmail, normalizeUsername } from "@/lib/members";
import { todayIST } from "@/lib/dates";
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
  return {
    ok: true,
    message:
      on.length === 2
        ? "Saved. Members see NSE and BSE; updates by 13:00 and 16:45."
        : `Saved. Members see ${on[0]} only; updates by 10:00, 12:00, 14:00 and 16:45.`,
  };
}

export type MemberState = { ok: boolean; message: string; username?: string; password?: string; expires?: string | null } | null;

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

/** "" → no expiry; otherwise a YYYY-MM-DD date that isn't in the past (India time). */
function readExpiry(formData: FormData): { value: string | null } | { error: string } {
  const raw = String(formData.get("expires") ?? "").trim();
  if (!raw) return { value: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(raw))) return { error: "Pick a valid expiry date." };
  if (raw < todayIST()) return { error: "The expiry date is in the past." };
  return { value: raw };
}

export async function createMember(_: MemberState, formData: FormData): Promise<MemberState> {
  const username = normalizeUsername(String(formData.get("username") ?? ""));
  const password = String(formData.get("password") ?? "");
  const expiry = readExpiry(formData);
  const problem = checkUsername(username) ?? checkPassword(password) ?? ("error" in expiry ? expiry.error : null);
  if (problem || "error" in expiry) return { ok: false, message: problem ?? "" };

  return asAdmin(async () => {
    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email: memberEmail(username),
      password,
      email_confirm: true,
      // temp_password: the member chooses their own password at first sign-in.
      user_metadata: { username, temp_password: true },
    });
    if (error || !data.user) {
      return { ok: false, message: error && taken(error.message) ? `The username “${username}” is taken.` : "Couldn't create the member. Try again." };
    }
    // The sign-up trigger has made a pending profile; approve it.
    const { error: profileError } = await admin
      .from("profiles")
      .upsert({ id: data.user.id, email: memberEmail(username), username, tradingview_username: username, status: "approved", expires_at: expiry.value });
    if (profileError) {
      await admin.auth.admin.deleteUser(data.user.id);
      return { ok: false, message: "Couldn't save the member. Run the usernames SQL in Supabase, then try again." };
    }
    return { ok: true, message: `${username} can sign in now.`, username, password, expires: expiry.value };
  });
}

export async function setExpiry(_: MemberState, formData: FormData): Promise<MemberState> {
  const id = String(formData.get("id") ?? "");
  const expiry = readExpiry(formData);
  if ("error" in expiry) return { ok: false, message: expiry.error };

  return asAdmin(async () => {
    const admin = await memberTarget(id);
    const { error } = await admin.from("profiles").update({ expires_at: expiry.value }).eq("id", id);
    if (error) return { ok: false, message: "Couldn't save the expiry. Try again." };
    return { ok: true, message: expiry.value ? `Access ends after ${expiry.value}.` : "No expiry: access stays until you change it." };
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
    const { data: current } = await admin.auth.admin.getUserById(id);
    const { error } = await admin.auth.admin.updateUserById(id, {
      email: memberEmail(username),
      email_confirm: true,
      user_metadata: { ...current.user?.user_metadata, username },
    });
    if (error) return { ok: false, message: taken(error.message) ? `The username “${username}” is taken.` : "Couldn't change the username. Try again." };
    await admin.from("profiles").update({ username, tradingview_username: username, email: memberEmail(username) }).eq("id", id);
    return { ok: true, message: `Username changed to ${username} (also their TradingView username). Password unchanged.`, username };
  });
}

export async function resetPassword(_: MemberState, formData: FormData): Promise<MemberState> {
  const id = String(formData.get("id") ?? "");
  const password = String(formData.get("password") ?? "");
  const problem = checkPassword(password);
  if (problem) return { ok: false, message: problem };

  return asAdmin(async () => {
    const admin = await memberTarget(id);
    const { data: current } = await admin.auth.admin.getUserById(id);
    const { error } = await admin.auth.admin.updateUserById(id, {
      password,
      user_metadata: { ...current.user?.user_metadata, temp_password: true },
    });
    if (error) return { ok: false, message: "Couldn't set the password. Try again." };
    return { ok: true, message: "Temporary password set. They'll choose their own at next sign-in.", password };
  });
}
