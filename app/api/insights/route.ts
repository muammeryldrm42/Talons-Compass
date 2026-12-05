import { errorJson } from "@/lib/cg";
import { coinInsights, solanaBriefing } from "@/lib/insights";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const CACHE = { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" };

// GET /api/insights?mint=<token mint>   CoinGecko AI insights and news for one token
// GET /api/insights?feed=solana          the Solana briefing
export async function GET(req: Request) {
  const u = new URL(req.url);
  try {
    if (u.searchParams.get("feed") === "solana") return Response.json(await solanaBriefing(), { headers: CACHE });
    const mint = u.searchParams.get("mint") || "";
    if (!ADDR.test(mint)) return Response.json({ error: "Invalid mint" }, { status: 400 });
    return Response.json(await coinInsights(mint), { headers: CACHE });
  } catch (e) {
    return errorJson(e);
  }
}
