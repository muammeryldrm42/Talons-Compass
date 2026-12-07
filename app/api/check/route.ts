import { errorJson } from "@/lib/cg";
import { checkToken } from "@/lib/check";
import { ADDR, SYMBOL } from "@/lib/badge";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// GET /api/check?q=<mint | pool | $SYMBOL>&usd=<trade size>   One report before buying a token
export async function GET(req: Request) {
  const u = new URL(req.url);
  const q = (u.searchParams.get("q") || "").trim();
  const amount = Math.round(Number(u.searchParams.get("usd") || 500));
  if (!ADDR.test(q) && !SYMBOL.test(q)) return Response.json({ error: "Paste a Solana token address or a symbol like WIF" }, { status: 400 });
  if (!Number.isFinite(amount) || amount < 1 || amount > 10_000_000) return Response.json({ error: "Trade size must be between $1 and $10,000,000" }, { status: 400 });
  try {
    const d = await checkToken(q, amount, u.origin);
    return Response.json(d, { headers: { "Cache-Control": `public, s-maxage=${d.found ? 60 : 600}, stale-while-revalidate=300` } });
  } catch (e) {
    return errorJson(e);
  }
}
