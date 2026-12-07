import { miniCharts } from "@/app/chart/actions";

// The screener grid's small charts. A plain request, not a server action: actions run one at a time and
// their reply (with the renewed sign-in cookie) refreshes the page; requests run side by side.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const res = await miniCharts(q.get("ex") ?? "", (q.get("s") ?? "").split(",").filter(Boolean), q.get("tf") ?? "D");
  return Response.json(res, { headers: { "Cache-Control": "private, no-store" } });
}
