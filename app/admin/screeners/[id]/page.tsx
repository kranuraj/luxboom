import { notFound } from "next/navigation";
import { AdminScreenerDetail } from "@/components/AdminScreenerDetail";
import { isDemo } from "@/lib/config";
import { describe, parseRule } from "@/lib/screeners/rules";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Screener · Admin · LuxBoom" };

// One screener's stocks. The criteria are put into plain words here, on the server.
export default async function ScreenerPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  let lines: string[] = [];
  if (!isDemo) {
    const { data } = await (await createClient()).from("screeners").select("rule").eq("id", id).maybeSingle();
    if (data?.rule) lines = describe(parseRule(data.rule as string));
  }
  return <AdminScreenerDetail demo={isDemo} id={id} lines={lines} />;
}
