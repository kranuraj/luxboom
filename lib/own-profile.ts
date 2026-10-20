import "server-only";
import { isDemo } from "@/lib/config";
import { displayLogin } from "@/lib/members";
import { createClient } from "@/lib/supabase/server";

export type OwnProfile = {
  id: string;
  name: string;
  tradingview: string;
  email: string | null;
  isAdmin: boolean;
  /** False until the name and TradingView columns have been added to the database. */
  canEdit: boolean;
  /** On a temporary password from the admin. */
  tempPassword: boolean;
};

/** The signed-in member's details, with the name pre-filled from Google when they haven't set one. */
export async function readOwnProfile(): Promise<OwnProfile> {
  if (isDemo) return { id: "demo", name: "Demo", tradingview: "", email: null, isAdmin: true, canEdit: true, tempPassword: false };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return { id: "guest", name: "", tradingview: "", email: null, isAdmin: false, canEdit: false, tempPassword: false };

  const meta = user.user_metadata ?? {};
  const googleName = (meta.full_name ?? meta.name ?? "") as string;
  const tempPassword = meta.temp_password === true;
  const full = await supabase.from("profiles").select("is_admin, full_name, tradingview_username").eq("id", user.id).maybeSingle();
  if (full.error) {
    const basic = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
    return { id: user.id, name: googleName, tradingview: "", email: displayLogin(user.email, meta), isAdmin: Boolean(basic.data?.is_admin), canEdit: false, tempPassword };
  }
  return {
    id: user.id,
    name: full.data?.full_name ?? googleName,
    tradingview: full.data?.tradingview_username ?? "",
    email: displayLogin(user.email, meta),
    isAdmin: Boolean(full.data?.is_admin),
    canEdit: true,
    tempPassword,
  };
}
