import { cg, errorJson } from "@/lib/cg";
import { signalHistory, LIVE_WINDOW, HISTORY_BARS, SIGNAL_THRESHOLD, CONFIRM_BARS } from "@/lib/signalHistory";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Same timeframes as the chart. `cdn` is how long Vercel's CDN keeps the result,
// so everyone sees the same arrows and the strategies run once per period.
const TF_MAP: Record<string, { tf: string; agg: number; ttl: number; cdn: number }> = {
  "15m": { tf: "minute", agg: 15, ttl: 60, cdn: 300 },
  "1h": { tf: "hour", agg: 1, ttl: 120, cdn: 900 },
  "4h": { tf: "hour", agg: 4, ttl: 300, cdn: 1800 },
  "1d": { tf: "day", agg: 1, ttl: 900, cdn: 3600 },
};
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// GET /api/signals?pool=<pool>&mint=<mint>&tf=15m|1h|4h|1d
export async function GET(req: Request) {
  const u = new URL(req.url);
  const pool = u.searchParams.get("pool") || "";
  const mint = u.searchParams.get("mint") || "";
  const m = TF_MAP[u.searchParams.get("tf") || "4h"];
  if (!ADDR.test(pool) || !m) return Response.json({ error: "Invalid pool or timeframe" }, { status: 400 });
  const token = ADDR.test(mint) ? mint : "base";
  try {
    // Enough history for a full live window behind each of the last HISTORY_BARS bars
    const limit = Math.min(1000, LIVE_WINDOW + HISTORY_BARS);
    const j = await cg<any>(
      `/onchain/networks/solana/pools/${pool}/ohlcv/${m.tf}?aggregate=${m.agg}&limit=${limit}&currency=usd&token=${token}`,
      m.ttl
    );
    const list: any[] = j?.data?.attributes?.ohlcv_list || [];
    const seen = new Set<number>();
    const candles = list
      .map((k) => ({ time: Number(k[0]), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +(k[5] || 0) }))
      .filter((c) => c.time > 0 && c.close > 0 && c.high >= c.low && !seen.has(c.time) && seen.add(c.time))
      .sort((a, b) => a.time - b.time);
    const { markers, points } = signalHistory(candles);
    const last = points[points.length - 1] || null;
    return Response.json(
      { markers, bars: points.length, current: last ? { dir: last.dir, score: last.score } : null, rule: { threshold: SIGNAL_THRESHOLD, confirm: CONFIRM_BARS } },
      { headers: { "Cache-Control": `public, s-maxage=${m.cdn}, stale-while-revalidate=86400` } }
    );
  } catch (e) {
    return errorJson(e);
  }
}
