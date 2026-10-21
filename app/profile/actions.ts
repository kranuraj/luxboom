"use server";

import { isDemo } from "@/lib/config";
import { checkPassword } from "@/lib/members";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type PasswordState = { ok: boolean; message: string };

/**
 * Sets the signed-in person's own password. Done on the server with the admin client so it
 * works whatever Supabase's "secure password change" setting is; the session is verified first.
 * Also clears the temporary-password flag.
 */
export async function changeOwnPassword(password: string): Promise<PasswordState> {
  const problem = checkPassword(password);
  if (problem) return { ok: false, message: problem };
  if (isDemo) return { ok: false, message: "Passwords can't be changed in demo mode." };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return { ok: false, message: "Your session ended. Sign in again, then change your password." };

  try {
    const { error } = await createAdminClient().auth.admin.updateUserById(user.id, {
      password,
      user_metadata: { ...user.user_metadata, temp_password: false },
    });
    if (error) {
      return { ok: false, message: /weak|short|characters/i.test(error.message) ? `Supabase says: ${error.message}` : "Couldn't save the password. Try again." };
    }
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
  return { ok: true, message: "Password saved. Use it next time you sign in." };
}
