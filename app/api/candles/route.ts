import { cg, errorJson } from "@/lib/cg";

export const dynamic = "force-dynamic";

// Candles for the in-app chart, from the CoinGecko onchain OHLCV endpoint.
const TF_MAP: Record<string, { tf: string; agg: number; ttl: number }> = {
  "15m": { tf: "minute", agg: 15, ttl: 60 },
  "1h": { tf: "hour", agg: 1, ttl: 120 },
  "4h": { tf: "hour", agg: 4, ttl: 300 },
  "1d": { tf: "day", agg: 1, ttl: 900 },
};
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// GET /api/candles?pool=<pool>&mint=<mint>&tf=15m|1h|4h|1d
export async function GET(req: Request) {
  const u = new URL(req.url);
  const pool = u.searchParams.get("pool") || "";
  const mint = u.searchParams.get("mint") || "";
  const m = TF_MAP[u.searchParams.get("tf") || "4h"];
  if (!ADDR.test(pool) || !m) return Response.json({ error: "Invalid pool or timeframe" }, { status: 400 });
  const token = ADDR.test(mint) ? mint : "base";
  try {
    const j = await cg<any>(
      `/onchain/networks/solana/pools/${pool}/ohlcv/${m.tf}?aggregate=${m.agg}&limit=300&currency=usd&token=${token}`,
      m.ttl
    );
    const list: any[] = j?.data?.attributes?.ohlcv_list || [];
    const seen = new Set<number>();
    const candles = list
      .map((k) => ({ time: Number(k[0]), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +(k[5] || 0) }))
      .filter((c) => c.time > 0 && c.close > 0 && c.high >= c.low && !seen.has(c.time) && seen.add(c.time))
      .sort((a, b) => a.time - b.time);
    return Response.json({ candles });
  } catch (e) {
    return errorJson(e);
  }
}
