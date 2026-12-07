import { errorJson } from "@/lib/cg";
import { holderGrowth, holderGrowthList } from "@/lib/holdersGrowth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// GET /api/holders-growth              Trending and most traded Solana tokens by holder growth
// GET /api/holders-growth?mint=<mint>  One token's holders now, a day and a week ago
export async function GET(req: Request) {
  const mint = new URL(req.url).searchParams.get("mint");
  try {
    if (mint !== null) {
      if (!ADDR.test(mint)) return Response.json({ error: "Invalid mint" }, { status: 400 });
      const g = await holderGrowth(mint);
      return Response.json(g ? { found: true, ...g } : { found: false }, { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" } });
    }
    return Response.json(await holderGrowthList(), { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" } });
  } catch (e) {
    return errorJson(e);
  }
}
