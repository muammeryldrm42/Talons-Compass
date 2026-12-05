import { errorJson } from "@/lib/cg";
import { ADDR, topTraders, summarize, walletView } from "@/lib/smart";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const CACHE = { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=1800" };

// GET /api/smart?mint=<token mint>&sort=<sort>   top traders on a token
// GET /api/smart?wallet=<address>                 a wallet's PnL, holdings and recent trades
export async function GET(req: Request) {
  const u = new URL(req.url);
  const mint = u.searchParams.get("mint") || "";
  const wallet = u.searchParams.get("wallet") || "";
  try {
    if (wallet) {
      if (!ADDR.test(wallet)) return Response.json({ error: "Invalid wallet address" }, { status: 400 });
      return Response.json(await walletView(wallet), { headers: CACHE });
    }
    if (!ADDR.test(mint)) return Response.json({ error: "Invalid token mint" }, { status: 400 });
    const sort = u.searchParams.get("sort") || "realized_pnl_usd_desc";
    const list = await topTraders(mint, sort);
    // The summary is always about the most profitable wallets
    const byRealized = list.sort === "realized_pnl_usd_desc" ? list.traders : (await topTraders(mint, "realized_pnl_usd_desc")).traders;
    return Response.json({ ...list, summary: summarize(byRealized) }, { headers: CACHE });
  } catch (e) {
    return errorJson(e);
  }
}
