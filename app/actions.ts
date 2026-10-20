"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isDemo } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  if (!isDemo) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  (await cookies()).delete("lb_access");
  redirect("/login");
}
