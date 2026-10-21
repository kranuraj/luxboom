import "server-only";
import type { Terms } from "@/components/TermsContent";
import { isDemo } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_TERMS_BODY, DEFAULT_TERMS_VERSION } from "@/lib/terms-default";

const FALLBACK: Terms = { version: DEFAULT_TERMS_VERSION, body: DEFAULT_TERMS_BODY, updatedAt: null };

/**
 * The current (latest) Terms of use. The first time it's needed, the built-in text is saved as
 * version 2, so every agreement points at a stored version. Falls back to the built-in text if the
 * terms table doesn't exist yet.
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
  if (data) return { version: data.version, body: data.body, updatedAt: data.created_at };

  try {
    const admin = createAdminClient();
    await admin.from("terms_documents").upsert({ version: DEFAULT_TERMS_VERSION, body: DEFAULT_TERMS_BODY }, { onConflict: "version", ignoreDuplicates: true });
    const { data: seeded } = await admin.from("terms_documents").select("version, body, created_at").eq("version", DEFAULT_TERMS_VERSION).maybeSingle();
    if (seeded) return { version: seeded.version, body: seeded.body, updatedAt: seeded.created_at };
  } catch {
    // No server key (local development): show the built-in text.
  }
  return FALLBACK;
}

/** SHA-256 of the exact terms text, stored with each agreement so the wording can be proven later. */
export async function termsFingerprint(body: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
