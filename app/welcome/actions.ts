"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isDemo } from "@/lib/config";
import { checkProfile } from "@/lib/profile-rules";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentTerms, termsFingerprint } from "@/lib/terms-store";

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

export type TermsAnswer = {
  /** The version shown in the pop-up. */
  version: number;
  /** When the button was pressed, on the member's device, and its time zone. */
  clientTime: string;
  timeZone: string;
  /** Whether they scrolled to the end before answering. */
  readToEnd: boolean;
};

/**
 * Logs an answer to the Terms of use as evidence: who, which version and the exact wording's
 * fingerprint, server and device time, IP, browser, session. The log can't be edited or deleted.
 */
async function recordTerms(answer: TermsAnswer, action: "accepted" | "declined"): Promise<{ ok: boolean; message: string }> {
  if (isDemo) return { ok: true, message: "Saved." };
  const supabase = await createClient();
  const [{ data }, { data: claimData }, terms] = await Promise.all([supabase.auth.getUser(), supabase.auth.getClaims(), getCurrentTerms()]);
  const user = data.user;
  if (!user) return { ok: false, message: "Your session ended. Sign in again." };
  if (action === "accepted" && answer.version !== terms.version) {
    return { ok: false, message: "The terms were just updated. Reload the page to read the latest version." };
  }

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || null;
  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("username, full_name, email").eq("id", user.id).maybeSingle();
  const clientTime = Number.isNaN(Date.parse(answer.clientTime)) ? null : new Date(answer.clientTime).toISOString();

  const { error } = await admin.from("terms_acceptances").insert({
    user_id: user.id,
    action,
    version: terms.version,
    terms_sha256: await termsFingerprint(terms.body),
    client_time: clientTime,
    client_timezone: answer.timeZone.slice(0, 64) || null,
    read_to_end: answer.readToEnd,
    ip,
    user_agent: (h.get("user-agent") ?? "").slice(0, 500) || null,
    session_id: (claimData?.claims?.session_id as string | undefined) ?? null,
    username: profile?.username ?? null,
    full_name: profile?.full_name ?? null,
    email: profile?.email ?? user.email ?? null,
  });
  if (error) return { ok: false, message: "Couldn't save that. Try again in a moment." };

  if (action === "accepted") {
    const { error: profileError } = await admin
      .from("profiles")
      .update({ terms_version: terms.version, terms_accepted_at: new Date().toISOString() })
      .eq("id", user.id);
    if (profileError) return { ok: false, message: "Couldn't save that. Try again in a moment." };
    (await cookies()).delete("lb_access");
  }
  return { ok: true, message: "Saved." };
}

/** "I agree": records the agreement; the caller then continues into the app. */
export async function acceptTerms(answer: TermsAnswer) {
  return recordTerms(answer, "accepted");
}

/** "I don't agree": records the refusal, then signs out. */
export async function declineTerms(answer: TermsAnswer) {
  await recordTerms(answer, "declined");
  await signOut();
}
