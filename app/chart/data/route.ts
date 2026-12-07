import { chartData } from "@/app/chart/actions";

// The chart for switching stock in place. A plain request, not a server action: an action's reply
// (with the renewed sign-in cookie) makes Next.js refresh the page, which rebuilt the whole chart and
// closed the side panel.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const res = await chartData(q.get("ex") ?? "", q.get("sym") ?? "", q.get("tf") ?? "D", false, q.get("bench") ?? undefined);
  return Response.json(res, { headers: { "Cache-Control": "private, no-store" } });
}
