import { NextResponse } from "next/server";
import { flipPrices } from "@/lib/flip";
import { ADDR } from "@/lib/read";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// GET /api/flip?pool=<pool>&mint=<mint>
// The prices at which the Compass read would change, overall and per timeframe.
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const pool = sp.get("pool") || "";
  const mint = sp.get("mint") || "";
  if (!ADDR.test(pool) || !ADDR.test(mint)) return NextResponse.json({ error: "pool and mint must be Solana addresses" }, { status: 400 });
  try {
    const data = await flipPrices(pool, mint);
    return NextResponse.json(data, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
  } catch (e: any) {
    const msg = e?.message || "failed";
    return NextResponse.json({ error: msg, missingKey: /COINGECKO_API_KEY/.test(msg) }, { status: 502 });
  }
}
