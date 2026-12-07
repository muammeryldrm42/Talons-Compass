import { errorJson } from "@/lib/cg";
import { dexShares } from "@/lib/dexes";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// GET /api/dexes   Solana DEX volume share over 24 hours, 6 hours and 1 hour
export async function GET() {
  try {
    return Response.json(await dexShares(), { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=1800" } });
  } catch (e) {
    return errorJson(e);
  }
}
