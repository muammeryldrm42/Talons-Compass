import { cg, errorJson } from "@/lib/cg";
import { Candle } from "@/lib/indicators";
import { TIMEFRAMES, Timeframe, readTimeframe, overall, STRATEGY_COUNT } from "@/lib/direction";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const TF_MAP: Record<Timeframe, { tf: string; agg: number; ttl: number }> = {
  "15m": { tf: "minute", agg: 15, ttl: 60 },
  "1h": { tf: "hour", agg: 1, ttl: 120 },
  "4h": { tf: "hour", agg: 4, ttl: 300 },
  "1d": { tf: "day", agg: 1, ttl: 900 },
};

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

async function candlesFor(pool: string, token: string, tf: Timeframe): Promise<Candle[]> {
  const m = TF_MAP[tf];
  const j = await cg<any>(
    `/onchain/networks/solana/pools/${pool}/ohlcv/${m.tf}?aggregate=${m.agg}&limit=300&currency=usd&token=${token}`,
    m.ttl
  );
  const list: any[] = j?.data?.attributes?.ohlcv_list || [];
  const seen = new Set<number>();
  return list
    .map((k) => ({ time: Number(k[0]), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +(k[5] || 0) }))
    .filter((c) => c.time > 0 && c.close > 0 && c.high >= c.low && !seen.has(c.time) && seen.add(c.time))
    .sort((a, b) => a.time - b.time);
}

// GET /api/direction?pool=<pool address>&mint=<token mint>
export async function GET(req: Request) {
  const u = new URL(req.url);
  const pool = u.searchParams.get("pool") || "";
  const mint = u.searchParams.get("mint") || "";
  if (!ADDR.test(pool)) return Response.json({ error: "Invalid pool" }, { status: 400 });
  const token = ADDR.test(mint) ? mint : "base";

  try {
    const series = await Promise.all(
      TIMEFRAMES.map(async (tf) => {
        try { return { tf, candles: await candlesFor(pool, token, tf), err: null as string | null }; }
        catch (e: any) { return { tf, candles: [] as Candle[], err: e?.message || "fetch failed" }; }
      })
    );
    // Missing key or auth failure on every timeframe: surface it
    if (series.every((s) => s.err)) throw new Error(series[0].err || "CoinGecko request failed");

    const reads = series.map((s) => readTimeframe(s.tf, s.candles));
    return Response.json({ pool, mint, strategies: STRATEGY_COUNT, overall: overall(reads), timeframes: reads });
  } catch (e) {
    return errorJson(e);
  }
}
