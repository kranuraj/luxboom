import "server-only";
import type { Terms } from "@/components/TermsContent";
import { isDemo } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_TERMS_BODY, DEFAULT_TERMS_VERSION } from "@/lib/terms-default";

const FALLBACK: Terms = { version: DEFAULT_TERMS_VERSION, body: DEFAULT_TERMS_BODY, updatedAt: null };

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Saves the built-in terms as their version when nothing as new is stored yet, so every agreement
 * points at a stored version and a new built-in version reaches members on the next deploy.
 * Returns the latest stored version afterwards (null if the table can't be read).
 */
export async function seedBuiltInTerms(admin: AdminClient) {
  const read = () => admin.from("terms_documents").select("version, body, created_at").order("version", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await read();
  if (error) return null;
  if (data && data.version >= DEFAULT_TERMS_VERSION) return data;
  await admin.from("terms_documents").upsert({ version: DEFAULT_TERMS_VERSION, body: DEFAULT_TERMS_BODY }, { onConflict: "version", ignoreDuplicates: true });
  return (await read()).data ?? data;
}

/**
 * The current (latest) Terms of use. Falls back to the built-in text if the terms table doesn't
 * exist yet (or there's no server key, in local development).
 */
export async function getCurrentTerms(): Promise<Terms> {
  if (isDemo) return FALLBACK;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("terms_documents")
    .select("version, body, created_at")
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return FALLBACK;
  if (data && data.version >= DEFAULT_TERMS_VERSION) return { version: data.version, body: data.body, updatedAt: data.created_at };

  try {
    const seeded = await seedBuiltInTerms(createAdminClient());
    if (seeded) return { version: seeded.version, body: seeded.body, updatedAt: seeded.created_at };
  } catch {
    // No server key (local development): show the built-in text.
  }
  return data ? { version: data.version, body: data.body, updatedAt: data.created_at } : FALLBACK;
}

/** One stored version of the terms, or null. */
export async function getTermsVersion(version: number): Promise<Terms | null> {
  if (isDemo || !Number.isInteger(version)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("terms_documents").select("version, body, created_at").eq("version", version).maybeSingle();
  return data ? { version: data.version, body: data.body, updatedAt: data.created_at } : null;
}

/** SHA-256 of the exact terms text, stored with each agreement so the wording can be proven later. */
export async function termsFingerprint(body: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
