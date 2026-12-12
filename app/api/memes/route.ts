import { buildMemes } from "@/lib/memes";
import { singleFlight } from "@/lib/singleFlight";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// GET /api/memes   today's Solana market as memes, from live data
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  const d = await singleFlight(`memes:${origin}`, 300_000, () => buildMemes(origin));
  if (!d.memes.length) return Response.json({ error: "No data source answered. Check the CoinGecko API key and try again." }, { status: 502 });
  return Response.json(d, { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=21600" } });
}
