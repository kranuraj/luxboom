import { moverCharts } from "@/app/chart/actions";

// Big movers cards (Model Book). A plain request, not a server action, like the other small charts.
export async function GET(req: Request) {
  const res = await moverCharts((new URL(req.url).searchParams.get("id") ?? "").split(",").filter(Boolean));
  return Response.json(res, { headers: { "Cache-Control": "private, no-store" } });
}
