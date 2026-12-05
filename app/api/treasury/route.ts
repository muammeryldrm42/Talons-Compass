import { errorJson } from "@/lib/cg";
import { solTreasuries, treasuryTransactions, treasuryHistory } from "@/lib/treasury";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ID = /^[a-z0-9-]{1,80}$/;
const CACHE = { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400" };

// GET /api/treasury                 companies holding SOL with totals
// GET /api/treasury?entity=<id>     one company's SOL transactions
// GET /api/treasury?view=history    SOL held by all companies over time, with the SOL price
export async function GET(req: Request) {
  const u = new URL(req.url);
  const entity = u.searchParams.get("entity");
  try {
    if (entity) {
      if (!ID.test(entity)) return Response.json({ error: "Invalid entity" }, { status: 400 });
      return Response.json({ transactions: await treasuryTransactions(entity) }, { headers: CACHE });
    }
    const data = await solTreasuries();
    if (u.searchParams.get("view") === "history") {
      const ids = data.companies.map((c) => c.id).filter(Boolean) as string[];
      return Response.json(await treasuryHistory(ids), { headers: CACHE });
    }
    return Response.json(data, { headers: CACHE });
  } catch (e) {
    return errorJson(e);
  }
}
