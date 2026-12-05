import { errorJson } from "@/lib/cg";
import { readPool, ADDR } from "@/lib/read";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// GET /api/direction?pool=<pool address>&mint=<token mint>
// Shared CDN cache: every visitor in the same minute gets the same read.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const pool = u.searchParams.get("pool") || "";
  const mint = u.searchParams.get("mint") || "";
  if (!ADDR.test(pool)) return Response.json({ error: "Invalid pool" }, { status: 400 });
  try {
    const r = await readPool(pool, mint);
    return Response.json(r, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=600" } });
  } catch (e) {
    return errorJson(e);
  }
}
