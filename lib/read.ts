// Reads one pool on every timeframe with the direction engine.
// Shared by /api/direction, /api/scan and the MCP tools.
import { cg } from "@/lib/cg";
import { Candle } from "@/lib/indicators";
import { TIMEFRAMES, Timeframe, readTimeframe, overall, STRATEGY_COUNT, TfRead, Overall } from "@/lib/direction";

const TF_MAP: Record<Timeframe, { tf: string; agg: number; ttl: number }> = {
  "15m": { tf: "minute", agg: 15, ttl: 60 },
  "1h": { tf: "hour", agg: 1, ttl: 120 },
  "4h": { tf: "hour", agg: 4, ttl: 300 },
  "1d": { tf: "day", agg: 1, ttl: 900 },
};

export const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export interface PoolRead { pool: string; mint: string; strategies: number; overall: Overall; timeframes: TfRead[] }

export async function candlesFor(pool: string, token: string, tf: Timeframe): Promise<Candle[]> {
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

export async function readPool(pool: string, mint: string): Promise<PoolRead> {
  const token = ADDR.test(mint) ? mint : "base";
  const series = await Promise.all(
    TIMEFRAMES.map(async (tf) => {
      try { return { tf, candles: await candlesFor(pool, token, tf), err: null as string | null }; }
      catch (e: any) { return { tf, candles: [] as Candle[], err: e?.message || "fetch failed" }; }
    })
  );
  // Missing key or auth failure on every timeframe: surface it
  if (series.every((s) => s.err)) throw new Error(series[0].err || "CoinGecko request failed");
  const reads = series.map((s) => readTimeframe(s.tf, s.candles));
  return { pool, mint, strategies: STRATEGY_COUNT, overall: overall(reads), timeframes: reads };
}
