import { errorJson } from "@/lib/cg";
import { snapshot } from "@/lib/watch";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// GET /api/watch?mint=<mint>   The state of one token, for the position watcher
export async function GET(req: Request) {
  const mint = new URL(req.url).searchParams.get("mint") || "";
  if (!ADDR.test(mint)) return Response.json({ error: "Invalid mint" }, { status: 400 });
  try {
    return Response.json(await snapshot(mint), { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } });
  } catch (e) {
    return errorJson(e);
  }
}
