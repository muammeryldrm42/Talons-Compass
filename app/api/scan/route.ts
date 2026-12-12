import { errorJson } from "@/lib/cg";
import { PoolRow } from "@/lib/cg";
import { readPool, PoolRead } from "@/lib/read";
import { trendingTokens, topVolumeTokens, stockTokens, stockMemeTokens, categoryTokens, moverTokens } from "@/lib/universe";
import { SECTORS, SECTOR_SIZE } from "@/lib/sectors";
import { singleFlight } from "@/lib/singleFlight";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Candle fetches run in parallel; the strategy math runs one token at a time.
const PARALLEL = 6;

// GET /api/scan?list=trending|top|gainers|losers|stocks|stockmemes   or   /api/scan?sector=<id>
// One request reads a whole list. The CDN keeps the result for two minutes and
// serves it while refreshing in the background, so most visitors get it instantly.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const list = u.searchParams.get("list") || "";
  const sectorId = u.searchParams.get("sector") || "";
  const limit = Math.min(20, Math.max(1, Number(u.searchParams.get("limit")) || 20));

  if (sectorId && !SECTORS.some((x) => x.id === sectorId)) return Response.json({ error: "Unknown sector" }, { status: 400 });
  if (!sectorId && !["trending", "top", "stocks", "stockmemes", "gainers", "losers"].includes(list)) {
    return Response.json({ error: "Use list=trending|top|gainers|losers|stocks|stockmemes or sector=<id>" }, { status: 400 });
  }
  try {
    const out = await singleFlight(`scan:${sectorId || list}:${limit}`, 120_000, async () => {
      let tokens: PoolRow[];
      if (sectorId) tokens = await categoryTokens(SECTORS.find((x) => x.id === sectorId)!.category, SECTOR_SIZE);
      else if (list === "trending") tokens = (await trendingTokens(limit)).tokens;
      else if (list === "top") tokens = await topVolumeTokens(limit);
      else if (list === "stocks") tokens = await stockTokens(limit);
      else if (list === "stockmemes") tokens = (await stockMemeTokens(limit)).tokens;
      else tokens = (await moverTokens(list as "gainers" | "losers", Math.min(limit, 15))).tokens;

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

      // Every read failed: likely a key or plan problem, report it instead of caching it
      if (tokens.length && tokens.every((t) => "error" in reads[t.address])) {
        throw new Error((reads[tokens[0].address] as { error: string }).error);
      }
      return { tokens, reads, at: new Date().toISOString() };
    });
    // Stale answers are served for up to six hours while one background request refreshes them,
    // so a quiet site never makes a visitor wait for the full list to be read again
    return Response.json(out, { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=21600" } });
  } catch (e) {
    return errorJson(e);
  }
}
