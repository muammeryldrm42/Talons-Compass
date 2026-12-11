import { errorJson } from "@/lib/cg";
import { launchpads } from "@/lib/launchpads";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// GET /api/launchpads   Solana launchpads: launch pace, today's volume and best launch, day-one survival
export async function GET() {
  try {
    const d = await launchpads();
    // Without the live feed there is no pace: keep that answer for a minute only, so the next visit retries
    return Response.json(d, { headers: { "Cache-Control": d.paceLive ? "public, s-maxage=300, stale-while-revalidate=1200" : "public, s-maxage=60" } });
  } catch (e) {
    return errorJson(e);
  }
}
