import { errorJson } from "@/lib/cg";
import { solanaStables, solanaStableHistory } from "@/lib/stables";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const CACHE = { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=7200" };

// GET /api/stables                 stablecoins on Solana with day, week and month flows
// GET /api/stables?view=history    daily supply on Solana, weekly net flows and the SOL price
export async function GET(req: Request) {
  try {
    if (new URL(req.url).searchParams.get("view") === "history") return Response.json(await solanaStableHistory(), { headers: CACHE });
    return Response.json(await solanaStables(), { headers: CACHE });
  } catch (e) {
    return errorJson(e);
  }
}
