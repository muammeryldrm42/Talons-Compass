import { errorJson } from "@/lib/cg";
import { launchpads } from "@/lib/launchpads";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// GET /api/launchpads   Solana launchpads: launch pace, today's volume and best launch, day-one survival
export async function GET() {
  try {
    return Response.json(await launchpads(), { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=1200" } });
  } catch (e) {
    return errorJson(e);
  }
}
