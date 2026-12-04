import { cg, cgMemo, errorJson, toPoolRow, topPoolForMint, PoolRow, isStable } from "@/lib/cg";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// GET /api/universe?list=trending|top|new|stocks
// GET /api/universe?q=<name or symbol>
// GET /api/universe?mint=<token mint>
export async function GET(req: Request) {
  const u = new URL(req.url);
  const list = u.searchParams.get("list") || "";
  const q = (u.searchParams.get("q") || "").trim();
  const mint = (u.searchParams.get("mint") || "").trim();
  const limit = Math.min(30, Math.max(1, Number(u.searchParams.get("limit")) || 20));

  try {
    if (mint) {
      if (!ADDR.test(mint)) return Response.json({ error: "Invalid mint" }, { status: 400 });
      const p = await topPoolForMint(mint);
      return Response.json({ tokens: p ? [p] : [] });
    }

    if (list === "stocks") return Response.json({ tokens: await stockTokens(limit) });

    let raw: any[] = [];
    if (q) {
      const j = await cg<any>(`/onchain/search/pools?query=${encodeURIComponent(q.slice(0, 64))}&network=solana&page=1`, 120);
      raw = j?.data || [];
    } else if (list === "top") {
      return Response.json({ tokens: await topVolumeTokens(limit) });
    } else if (list === "trending") {
      // Two pages, because the risk filter below removes wash-traded pools
      const pages = await Promise.all([1, 2].map((n) => cg<any>(`/onchain/networks/solana/trending_pools?duration=24h&page=${n}`, 120).catch(() => null)));
      raw = pages.flatMap((p) => p?.data || []);
      const all = dedupe(raw);
      const rows = all.filter((r) => !r.risks.length && !isStable(r.symbol));
      return Response.json({ tokens: rows.slice(0, limit), filtered: all.length - rows.length });
    } else if (list === "new") {
      raw = (await cg<any>(`/onchain/networks/solana/new_pools?page=1`, 60))?.data || [];
    } else {
      return Response.json({ error: "Use list=trending|top|new|stocks, q= or mint=" }, { status: 400 });
    }
    // Search keeps risky pools (the token page warns about them) but drops empty ones
    const rows = dedupe(raw).filter((r) => r.liquidity >= 1000 || !q);
    return Response.json({ tokens: rows.slice(0, limit) });
  } catch (e) {
    return errorJson(e);
  }
}

// One row per token: its deepest pool in the list
function dedupe(raw: any[]): PoolRow[] {
  const byMint = new Map<string, PoolRow>();
  for (const p of raw) {
    const r = toPoolRow(p);
    if (!r) continue;
    const k = r.mint || r.address;
    const prev = byMint.get(k);
    if (!prev || r.liquidity > prev.liquidity) byMint.set(k, r);
  }
  return Array.from(byMint.values());
}

// Tokenized stocks on Solana (xStocks), from the CoinGecko category, each
// mapped to its deepest Solana pool.
async function stockTokens(limit: number): Promise<(PoolRow & { stockName: string })[]> {
  const markets = await cg<any[]>(
    `/coins/markets?vs_currency=usd&category=xstocks-ecosystem&order=market_cap_desc&per_page=100&page=1&price_change_percentage=24h`,
    600
  );
  const all = await cgMemo<any[]>(`/coins/list?include_platform=true`, 6 * 3600 * 1000);
  const solAddr = new Map<string, string>();
  for (const c of all || []) {
    const a = c?.platforms?.solana;
    if (a && typeof a === "string") solAddr.set(c.id, a);
  }
  const picked = (markets || []).filter((c) => solAddr.has(c.id)).slice(0, limit);
  const rows = await Promise.all(
    picked.map(async (c) => {
      const mint = solAddr.get(c.id)!;
      let p: PoolRow | null = null;
      try { p = await topPoolForMint(mint); } catch { p = null; }
      if (!p) return null;
      return {
        ...p,
        mint,
        symbol: String(c.symbol || p.symbol).toUpperCase(),
        stockName: String(c.name || ""),
        priceUsd: Number(c.current_price) || p.priceUsd,
        change24h: Number(c.price_change_percentage_24h ?? p.change24h) || 0,
      };
    })
  );
  return rows.filter(Boolean) as (PoolRow & { stockName: string })[];
}

// Top volume: coins listed on CoinGecko in the Solana ecosystem, ranked by 24h
// volume, each mapped to its deepest Solana pool. The raw onchain volume ranking
// is crowded with wash-traded pools of unlisted tokens, which this avoids.
// Stablecoins and pools that fail the risk checks are skipped.
async function topVolumeTokens(limit: number): Promise<PoolRow[]> {
  const markets = await cg<any[]>(
    `/coins/markets?vs_currency=usd&category=solana-ecosystem&order=volume_desc&per_page=100&page=1&price_change_percentage=24h`,
    300
  );
  const all = await cgMemo<any[]>(`/coins/list?include_platform=true`, 6 * 3600 * 1000);
  const solAddr = new Map<string, string>();
  for (const c of all || []) {
    const a = c?.platforms?.solana;
    if (a && typeof a === "string") solAddr.set(c.id, a);
  }
  const candidates = (markets || []).filter((c) => solAddr.has(c.id) && !isStable(String(c.symbol || "")));
  const out: PoolRow[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < candidates.length && out.length < limit; i += 10) {
    const batch = await Promise.all(candidates.slice(i, i + 10).map(async (c) => {
      const mint = solAddr.get(c.id)!;
      try { return { c, mint, pool: await topPoolForMint(mint) }; } catch { return { c, mint, pool: null }; }
    }));
    for (const { c, mint, pool } of batch) {
      // Skip risky pools, and bridged tokens whose Solana pool barely trades
      if (!pool || pool.risks.length || pool.volume24h < 50_000 || seen.has(mint)) continue;
      seen.add(mint);
      out.push({ ...pool, mint, symbol: String(c.symbol || pool.symbol).toUpperCase(), name: pool.name });
      if (out.length >= limit) break;
    }
  }
  return out;
}
