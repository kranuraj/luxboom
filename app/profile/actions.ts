"use server";

import { createClient as createPlainClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { isDemo, supabaseAnonKey, supabaseUrl } from "@/lib/config";
import { checkPassword, displayLogin, isMemberEmail, isTempPassword } from "@/lib/members";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { logEvent, rateLimit } from "@/lib/security";

export type PasswordState = { ok: boolean; message: string; signInAgain?: boolean };

const FRESH_LINK_MS = 10 * 60 * 1000;

/** True right after an email-link sign-in, so someone who forgot their password can set a new one. */
function signedInByLinkJustNow(amr: unknown) {
  if (!Array.isArray(amr)) return false;
  return amr.some((m) => {
    const entry = m as { method?: string; timestamp?: number };
    return ["otp", "magiclink"].includes(entry.method ?? "") && Date.now() - (entry.timestamp ?? 0) * 1000 < FRESH_LINK_MS;
  });
}

/**
 * Sets the signed-in person's own password, on the server. Asks for the current password unless
 * they're on a temporary one or just signed in by email link, so a borrowed session can't lock the
 * owner out. Other devices are signed out afterwards.
 */
export async function changeOwnPassword(password: string, currentPassword = ""): Promise<PasswordState> {
  const problem = checkPassword(password);
  if (problem) return { ok: false, message: problem };
  if (isDemo) return { ok: false, message: "Passwords can't be changed in demo mode." };

  const supabase = await createClient();
  const [{ data }, { data: claimData }] = await Promise.all([supabase.auth.getUser(), supabase.auth.getClaims()]);
  const user = data.user;
  const claims = claimData?.claims;
  if (!user || !user.email || !claims) return { ok: false, message: "Your session ended. Sign in again, then change your password." };

  // At most 5 password changes or checks per 10 minutes, so a borrowed session can't guess.
  const who = { userId: user.id, username: displayLogin(user.email) };
  if (!(await rateLimit("password_attempt", user.id, 5, 10, who.username))) {
    return { ok: false, message: "Too many attempts. Wait 10 minutes and try again." };
  }

  const temp = isTempPassword(user.app_metadata);
  // Members never sign in by email link, so the link shortcut is only for the admin's email.
  if (!temp && (isMemberEmail(user.email) || !signedInByLinkJustNow(claims.amr))) {
    if (!currentPassword) return { ok: false, message: "Enter your current password." };
    // Checked with a throwaway client that keeps no session.
    const check = createPlainClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await check.auth.signInWithPassword({ email: user.email, password: currentPassword });
    if (error) {
      await logEvent("password_wrong", who);
      return { ok: false, message: "Your current password isn't right." };
    }
  }

  // Set as the member themselves: Supabase then signs out every other session but keeps this one.
  // (Setting it with the admin key signs out this device too.)
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    console.error("changeOwnPassword:", error.message);
    if (/reauthenticat/i.test(error.code ?? error.message)) {
      // An old session on a temporary password: they've proved who they are by being signed in with
      // it, so set the password with the server key (this signs every device out) and ask them to
      // sign in with the new one.
      if (temp) {
        const { error: adminError } = await createAdminClient().auth.admin.updateUserById(user.id, {
          password,
          app_metadata: { ...user.app_metadata, temp_password: false },
        });
        if (!adminError) return { ok: true, message: "Password saved. Sign in with your new password.", signInAgain: true };
        console.error("changeOwnPassword admin:", adminError.message);
      }
      return { ok: false, message: "For your security, sign out and sign in again, then change your password." };
    }
    if (/same_password|different from the old/i.test(error.code ?? error.message)) {
      return { ok: false, message: "Choose a password you haven't used here before." };
    }
    if (/weak|short|characters|pwned/i.test(error.message)) return { ok: false, message: "Choose a longer or less common password." };
    return { ok: false, message: "Couldn't save the password. Try again in a moment." };
  }

  try {
    const admin = createAdminClient();
    if (temp) {
      // The flag lives in app_metadata, which only the server key can change.
      const { error: flagError } = await admin.auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, temp_password: false } });
      if (flagError) console.error("changeOwnPassword flag:", flagError.message);
    }
    // Belt and braces: sign out every other device; this one stays signed in.
    await admin.rpc("end_sessions", { p_user: user.id, p_keep: (claims.session_id as string | undefined) ?? null });
  } catch (e) {
    console.error("changeOwnPassword:", (e as Error).message);
  }
  (await cookies()).delete("lb_access");
  await logEvent("password_changed", who);
  return { ok: true, message: "Password saved. Other devices have been signed out." };
}
