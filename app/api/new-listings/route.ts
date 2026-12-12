import { errorJson } from "@/lib/cg";
import { newListings } from "@/lib/newlistings";
import { singleFlight } from "@/lib/singleFlight";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// GET /api/new-listings   Solana tokens CoinGecko listed in the last 7 days, with a safety check
export async function GET() {
  try {
    return Response.json(await singleFlight("newListings", 300000, newListings), { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=21600" } });
  } catch (e) {
    return errorJson(e);
  }
}
