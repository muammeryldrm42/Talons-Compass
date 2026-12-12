import { cg, errorJson, topPoolForMint, tokenImages } from "@/lib/cg";
import { dedupe, stockTokens, stockMemeTokens, topVolumeTokens, resolveSymbol, trendingTokens, moverTokens } from "@/lib/universe";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// GET /api/universe?list=trending|top|gainers|losers|new|stocks|stockmemes
// GET /api/universe?q=<name or symbol>
// GET /api/universe?mint=<token mint>
// GET /api/universe?resolve=<symbol or name>   best match, CoinGecko-listed tokens first
export async function GET(req: Request) {
  const u = new URL(req.url);
  const list = u.searchParams.get("list") || "";
  const q = (u.searchParams.get("q") || "").trim();
  const mint = (u.searchParams.get("mint") || "").trim();
  const resolve = (u.searchParams.get("resolve") || "").trim();
  const limit = Math.min(30, Math.max(1, Number(u.searchParams.get("limit")) || 20));

  try {
    if (mint) {
      if (!ADDR.test(mint)) return Response.json({ error: "Invalid mint" }, { status: 400 });
      const p = await topPoolForMint(mint, u.searchParams.get("pool"));
      return Response.json({ tokens: p ? [p] : [] });
    }

    if (resolve) {
      const t = await resolveSymbol(resolve);
      return Response.json({ tokens: t ? [t] : [] });
    }

    if (list === "stocks") return Response.json({ tokens: await stockTokens(limit) });
    if (list === "stockmemes") return Response.json(await stockMemeTokens(limit));
    if (list === "gainers" || list === "losers") return Response.json(await moverTokens(list, Math.min(limit, 15)));

    let raw: any[] = [];
    let imgs = new Map<string, string>();
    if (q) {
      const j = await cg<any>(`/onchain/search/pools?query=${encodeURIComponent(q.slice(0, 64))}&network=solana&include=base_token&page=1`, 120);
      raw = j?.data || [];
      imgs = tokenImages(j);
    } else if (list === "top") {
      return Response.json({ tokens: await topVolumeTokens(limit) });
    } else if (list === "trending") {
      return Response.json(await trendingTokens(limit));
    } else if (list === "new") {
      const j = await cg<any>(`/onchain/networks/solana/new_pools?include=base_token&page=1`, 60);
      raw = j?.data || [];
      imgs = tokenImages(j);
    } else {
      return Response.json({ error: "Use list=trending|top|gainers|losers|new|stocks|stockmemes, q= or mint=" }, { status: 400 });
    }
    // Search keeps risky pools (the token page warns about them) but drops empty ones
    const rows = dedupe(raw, imgs).filter((r) => r.liquidity >= 1000 || !q);
    // An exact symbol match comes first ("jup" finds JUP before JupUSD), CoinGecko's order otherwise
    if (q) {
      const want = q.replace(/^\$/, "").toLowerCase();
      const exact = (r: { symbol: string }) => (r.symbol || "").replace(/^\$/, "").toLowerCase() === want;
      rows.sort((a, b) => Number(exact(b)) - Number(exact(a)));
    }
    return Response.json({ tokens: rows.slice(0, limit) });
  } catch (e) {
    return errorJson(e);
  }
}
