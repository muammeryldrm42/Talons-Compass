import { errorJson } from "@/lib/cg";
import { freshTokens } from "@/lib/fresh";
import { singleFlight } from "@/lib/singleFlight";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// GET /api/fresh   Solana tokens launched in the last 24 hours, safety checked and read
export async function GET() {
  try {
    return Response.json(await singleFlight("fresh", 60_000, freshTokens), { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } });
  } catch (e) {
    return errorJson(e);
  }
}
