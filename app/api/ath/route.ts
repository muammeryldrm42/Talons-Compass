import { errorJson } from "@/lib/cg";
import { athList } from "@/lib/ath";
import { singleFlight } from "@/lib/singleFlight";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// GET /api/ath   Popular Solana-native tokens and how far they are from their all-time high
export async function GET() {
  try {
    return Response.json(await singleFlight("athList", 300000, athList), { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=21600" } });
  } catch (e) {
    return errorJson(e);
  }
}
