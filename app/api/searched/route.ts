import { errorJson } from "@/lib/cg";
import { mostSearched } from "@/lib/searched";
import { singleFlight } from "@/lib/singleFlight";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// GET /api/searched   Solana tokens among the most searched coins on CoinGecko
export async function GET() {
  try {
    return Response.json(await singleFlight("mostSearched", 120000, mostSearched), { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=21600" } });
  } catch (e) {
    return errorJson(e);
  }
}
