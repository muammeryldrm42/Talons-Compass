import { errorJson } from "@/lib/cg";
import { narratives, categorySolanaPools, CAT_ID } from "@/lib/narratives";
import { readPool, PoolRead } from "@/lib/read";
import { singleFlight } from "@/lib/singleFlight";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CACHE = { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=21600" };

// GET /api/narratives            categories trading on Solana, hottest first
// GET /api/narratives?id=<id>    one narrative's Solana tokens with Compass reads
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  try {
    if (id) {
      if (!CAT_ID.test(id)) return Response.json({ error: "Invalid category" }, { status: 400 });
      const { rows } = await categorySolanaPools(id);
      const tokens = rows.slice(0, 8);
      const reads: Record<string, PoolRead | { error: string }> = {};
      let i = 0;
      const worker = async () => {
        while (i < tokens.length) {
          const t = tokens[i++];
          try { reads[t.address] = await readPool(t.address, t.mint); } catch (e: any) { reads[t.address] = { error: e?.message || "read failed" }; }
        }
      };
      await Promise.all(Array.from({ length: 4 }, worker));
      return Response.json({ tokens, reads }, { headers: CACHE });
    }
    return Response.json(await singleFlight("narratives", 300_000, narratives), { headers: CACHE });
  } catch (e) {
    return errorJson(e);
  }
}
