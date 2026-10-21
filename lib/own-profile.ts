import "server-only";
import { isDemo } from "@/lib/config";
import { displayLogin, isTempPassword } from "@/lib/members";
import { TERMS_VERSION } from "@/lib/terms";
import { createClient } from "@/lib/supabase/server";

export type OwnProfile = {
  id: string;
  name: string;
  tradingview: string;
  /** Set for members who sign in with a username (which is also their TradingView username). */
  username: string | null;
  email: string | null;
  isAdmin: boolean;
  /** False until the name and TradingView columns have been added to the database. */
  canEdit: boolean;
  /** On a temporary password from the admin. */
  tempPassword: boolean;
  /** Hasn't agreed to the current Terms of use yet. */
  needsTerms: boolean;
};

const EMPTY: OwnProfile = {
  id: "guest",
  name: "",
  tradingview: "",
  username: null,
  email: null,
  isAdmin: false,
  canEdit: false,
  tempPassword: false,
  needsTerms: false,
};

/** The signed-in member's details. The session is checked locally, then one database read. */
export async function readOwnProfile(): Promise<OwnProfile> {
  if (isDemo) return { ...EMPTY, id: "demo", name: "Demo", isAdmin: true, canEdit: true };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return EMPTY;

  const meta = (claims.user_metadata ?? {}) as Record<string, unknown>;
  const { data: row } = await supabase.from("profiles").select("*").eq("id", claims.sub).maybeSingle();
  const p = (row ?? {}) as {
    is_admin?: boolean;
    full_name?: string | null;
    tradingview_username?: string | null;
    username?: string | null;
    terms_version?: number | null;
  };
  return {
    id: claims.sub,
    name: p.full_name ?? (typeof meta.full_name === "string" ? meta.full_name : ""),
    tradingview: p.tradingview_username ?? "",
    username: p.username ?? null,
    email: displayLogin(claims.email as string | undefined),
    isAdmin: Boolean(p.is_admin),
    canEdit: "tradingview_username" in p,
    tempPassword: isTempPassword(claims.app_metadata, meta),
    needsTerms: "terms_version" in p && (p.terms_version ?? 0) < TERMS_VERSION,
  };
}
