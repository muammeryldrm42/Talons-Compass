import { buildDaily, thread } from "@/lib/daily";
import { singleFlight } from "@/lib/singleFlight";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// GET /api/daily   today's Compass Daily report and its X thread
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  const d = await singleFlight(`daily:${origin}`, 300_000, () => buildDaily(origin));
  const sections = [d.sol, d.sectors.length, d.gainers.length, d.stables, d.treasuries, d.insights.length, d.mood].filter(Boolean).length;
  if (!sections) return Response.json({ error: "No data source answered. Check the CoinGecko API key and try again." }, { status: 502 });
  return Response.json({ ...d, thread: thread(d, `${origin}/daily`) }, { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=21600" } });
}
