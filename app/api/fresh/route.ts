import { errorJson } from "@/lib/cg";
import { freshTokens } from "@/lib/fresh";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// GET /api/fresh   Solana tokens launched in the last 24 hours, safety checked and read
export async function GET() {
  try {
    return Response.json(await freshTokens(), { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900" } });
  } catch (e) {
    return errorJson(e);
  }
}
