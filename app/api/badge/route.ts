import { errorJson } from "@/lib/cg";
import { badge, ADDR, SYMBOL } from "@/lib/badge";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "content-type" };

// GET /api/badge?q=<$SYMBOL | mint | pool>
// The compact read for the Compass Everywhere browser extension. One token per
// request so the CDN can share each answer between every user.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const q = (u.searchParams.get("q") || "").trim();
  if (!ADDR.test(q) && !SYMBOL.test(q)) return Response.json({ error: "Give a $SYMBOL, a token mint or a pool address" }, { status: 400, headers: CORS });
  try {
    const d = await badge(q, u.origin);
    return Response.json(d, { headers: { ...CORS, "Cache-Control": `public, s-maxage=${d.found ? 120 : 1800}, stale-while-revalidate=900` } });
  } catch (e) {
    const r = errorJson(e);
    return new Response(r.body, { status: r.status, headers: { ...CORS, "content-type": "application/json" } });
  }
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
