import { errorJson } from "@/lib/cg";
import { launchCheck } from "@/lib/launches";

export const dynamic = "force-dynamic";
export const maxDuration = 20;
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// GET /api/launches/check?mint=<mint>&pool=<pool, optional>   Quick check of a newly launched token
export async function GET(req: Request) {
  const u = new URL(req.url);
  const mint = u.searchParams.get("mint") || "";
  const pool = u.searchParams.get("pool") || "";
  if (!ADDR.test(mint) || (pool && !ADDR.test(pool))) return Response.json({ error: "Invalid mint or pool" }, { status: 400 });
  try {
    return Response.json(await launchCheck(mint, pool || null), { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
  } catch (e) {
    return errorJson(e);
  }
}
