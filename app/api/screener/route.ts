import { cg, errorJson, tokenImages, markCopycats, isStable } from "@/lib/cg";
import { dedupe } from "@/lib/universe";
import { readPool, PoolRead } from "@/lib/read";
import { toMegafilter, NUM_FIELDS, CHECKS } from "@/lib/screener";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PARALLEL = 6;

// GET /api/screener?liqMin=..&volMin=..&ageMax=..&gt=1&sort=..&page=1
// Pools from CoinGecko's onchain megafilter on Solana, each read by Compass.
// The read filter and the risky-pool filter run in the browser.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const f: Record<string, string> = {};
  for (const n of NUM_FIELDS) { const v = u.searchParams.get(n.key); if (v) f[n.key] = v; }
  for (const c of CHECKS) if (u.searchParams.get(c.key) === "1") f[c.key] = "1";
  f.sort = u.searchParams.get("sort") || "";
  const page = Math.min(5, Math.max(1, Number(u.searchParams.get("page")) || 1));

  try {
    const j = await cg<any>(`/onchain/pools/megafilter?${toMegafilter(f, page)}`, 120);
    // A Buy or Sell read on a stablecoin means nothing, so stablecoin pools are left out like on every other list
    const tokens = dedupe(j?.data || [], tokenImages(j)).filter((t) => !isStable(t.symbol, t.mint));
    // Copycats: this week's tokens that share a name with another mint in the same results
    markCopycats(tokens);
    const reads: Record<string, PoolRead | { error: string }> = {};
    let i = 0;
    const worker = async () => {
      while (i < tokens.length) {
        const t = tokens[i++];
        try { reads[t.address] = await readPool(t.address, t.mint); }
        catch (e: any) { reads[t.address] = { error: e?.message || "read failed" }; }
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    return Response.json(
      { tokens, reads, page, more: (j?.data || []).length >= 20, at: new Date().toISOString() },
      { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" } }
    );
  } catch (e) {
    return errorJson(e);
  }
}
