import { errorJson } from "@/lib/cg";
import { solanaFutures, tokenFutures } from "@/lib/futures";
import { singleFlight } from "@/lib/singleFlight";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// GET /api/futures             Open interest and funding for every Solana token with futures
// GET /api/futures?mint=<mint>  The same for one token
export async function GET(req: Request) {
  const mint = new URL(req.url).searchParams.get("mint");
  try {
    if (mint !== null) {
      if (!ADDR.test(mint)) return Response.json({ error: "Invalid mint" }, { status: 400 });
      return Response.json(await tokenFutures(mint), { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900" } });
    }
    return Response.json(await singleFlight("futures", 120_000, solanaFutures), { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=21600" } });
  } catch (e) {
    return errorJson(e);
  }
}
