"use server";

import { redirect } from "next/navigation";
import { isDemo } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

export type WelcomeState = { error: string } | null;

const TV_USERNAME = /^[A-Za-z0-9_.-]{2,40}$/;

export async function completeProfile(_: WelcomeState, formData: FormData): Promise<WelcomeState> {
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  const tradingview = String(formData.get("tradingview") ?? "").trim().replace(/^@/, "");

  if (name.length < 2) return { error: "Enter your name." };
  if (!TV_USERNAME.test(tradingview)) {
    return { error: "Enter your TradingView username: letters, numbers, dots, dashes or underscores, no spaces." };
  }
  if (isDemo) redirect("/");

  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_profile", { p_name: name, p_tradingview: tradingview });
  if (error) return { error: "Couldn't save your details. Try again in a moment." };

  // The middleware sends approved members to the screener and everyone else to the waiting page.
  redirect("/");
}
