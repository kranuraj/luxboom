"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isDemo } from "@/lib/config";
import { checkProfile } from "@/lib/profile-rules";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/security";
import { getCurrentTerms, getTermsVersion, termsFingerprint } from "@/lib/terms-store";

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

export type TermsAnswer = {
  /** The version shown in the pop-up. */
  version: number;
  /** When the button was pressed, on the member's device, and its time zone. */
  clientTime: string;
  timeZone: string;
  /** Whether they scrolled to the end before answering. */
  readToEnd: boolean;
  /** Ticked "I'm 18 or older and I've read the Privacy notice". */
  confirmedAdult: boolean;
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
  // At most 10 answers per 10 minutes per member.
  if (!(await rateLimit("terms_answer", user.id, 10, 10))) return { ok: false, message: "Too many attempts. Wait a few minutes and try again." };
  // Server actions can be called directly, so nothing from the browser is trusted as typed.
  const sent = (answer ?? {}) as Partial<Record<keyof TermsAnswer, unknown>>;
  if (action === "accepted" && sent.version !== terms.version) {
    return { ok: false, message: "The terms were just updated. Reload the page to read the latest version." };
  }
  if (action === "accepted" && sent.confirmedAdult !== true) {
    return { ok: false, message: "Confirm that you're 18 or older and have read the Privacy notice." };
  }
  // A refusal is logged against the version that was on screen, if it's a stored one.
  const shown =
    action === "declined" && typeof sent.version === "number" && sent.version !== terms.version
      ? ((await getTermsVersion(sent.version)) ?? terms)
      : terms;

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("username, full_name, email, status, is_admin, terms_version")
    .eq("id", user.id)
    .maybeSingle();
  // Only people who can use the screener answer the terms; anyone else has nothing to log.
  if (!profile || !(profile.is_admin || profile.status === "approved")) return { ok: false, message: "This login doesn't have access." };
  // Already agreed to this version: nothing new to record.
  if (action === "accepted" && (profile.terms_version ?? 0) >= terms.version) return { ok: true, message: "Saved." };
  if (action === "declined") {
    // One refusal per version every 10 minutes is enough evidence; more is noise.
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { count } = await admin
      .from("terms_acceptances")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("version", shown.version)
      .eq("action", "declined")
      .gte("accepted_at", since);
    if (count) return { ok: true, message: "Saved." };
  }

  const clientTime = typeof sent.clientTime === "string" && !Number.isNaN(Date.parse(sent.clientTime)) ? new Date(sent.clientTime).toISOString() : null;
  let timeZone: string | null = null;
  if (typeof sent.timeZone === "string" && sent.timeZone) {
    try {
      new Intl.DateTimeFormat("en", { timeZone: sent.timeZone.slice(0, 64) });
      timeZone = sent.timeZone.slice(0, 64);
    } catch {
      // not a real time zone: leave it out
    }
  }

  const h = await headers();
  // Vercel sets x-vercel-forwarded-for itself, so it can't be supplied by the browser.
  const ip =
    (h.get("x-vercel-forwarded-for") ?? "").split(",")[0].trim() ||
    (h.get("x-forwarded-for") ?? "").split(",")[0].trim() ||
    h.get("x-real-ip") ||
    null;

  const entry: Record<string, unknown> = {
    user_id: user.id,
    action,
    version: shown.version,
    terms_sha256: await termsFingerprint(shown.body),
    client_time: clientTime,
    client_timezone: timeZone,
    read_to_end: sent.readToEnd === true,
    ip,
    user_agent: (h.get("user-agent") ?? "").slice(0, 500) || null,
    session_id: (claimData?.claims?.session_id as string | undefined) ?? null,
    username: profile?.username ?? null,
    full_name: profile?.full_name ?? null,
    email: profile?.email ?? user.email ?? null,
    confirmed_adult: sent.confirmedAdult === true,
  };
  let { error } = await admin.from("terms_acceptances").insert(entry);
  if (error && (error.code === "PGRST204" || error.code === "42703" || /confirmed_adult/.test(error.message))) {
    // supabase/launch.sql not run yet: save the rest.
    delete entry.confirmed_adult;
    ({ error } = await admin.from("terms_acceptances").insert(entry));
  }
  if (error) {
    console.error("recordTerms:", error.message);
    return { ok: false, message: "Couldn't save that. Try again in a moment." };
  }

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
