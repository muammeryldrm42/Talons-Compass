// Holder growth: how fast a token gains or loses holders, from CoinGecko's
// historical holders chart (onchain, Beta).
import { cg, isStable, WSOL_MINT } from "@/lib/cg";
import { trendingTokens, topVolumeTokens } from "@/lib/universe";

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const PARALLEL = 8;

export interface Growth { holders: number; change24h: number | null; change7d: number | null; pct24h: number | null; pct7d: number | null; series: [number, number][] }

// Holder count now, a day ago and a week ago from the 7 day chart
export async function holderGrowth(mint: string): Promise<Growth | null> {
  const j = await cg<any>(`/onchain/networks/solana/tokens/${mint}/holders_chart?days=7`, 1800).catch(() => null);
  const raw: any[] = j?.data?.attributes?.token_holders_list || [];
  const series = raw.map((p) => [Date.parse(p?.[0]), Number(p?.[1])] as [number, number]).filter(([t, n]) => Number.isFinite(t) && Number.isFinite(n) && n > 0).sort((a, b) => a[0] - b[0]);
  if (series.length < 2) return null;
  const [lastT, now] = series[series.length - 1];
  const at = (msAgo: number) => { const target = lastT - msAgo; let best: [number, number] | null = null; for (const p of series) if (p[0] <= target) best = p; return best; };
  const d1 = at(86400_000), d7 = series[0][0] <= lastT - 6 * 86400_000 ? series[0] : null;
  const pct = (old: [number, number] | null) => (old && old[1] > 0 ? ((now - old[1]) / old[1]) * 100 : null);
  return { holders: now, change24h: d1 ? now - d1[1] : null, change7d: d7 ? now - d7[1] : null, pct24h: pct(d1), pct7d: pct(d7), series: series.filter((_, i) => i % Math.max(1, Math.floor(series.length / 60)) === 0 || i === series.length - 1) };
}

async function pool<T, R>(items: T[], fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: PARALLEL }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

// Trending and most traded Solana tokens, ranked by holder growth
export async function holderGrowthList() {
  const [tr, top] = await Promise.all([trendingTokens(40).catch(() => ({ tokens: [] as any[] })), topVolumeTokens(40).catch(() => [] as any[])]);
  const seen = new Set<string>();
  const tokens = [...tr.tokens, ...top].filter((t) => t?.mint && ADDR.test(t.mint) && t.mint !== WSOL_MINT && !isStable(t.symbol, t.mint) && !seen.has(t.mint) && seen.add(t.mint)).slice(0, 60);
  const growth = await pool(tokens, (t) => holderGrowth(t.mint).catch(() => null));
  const rows = tokens.map((t, i) => ({ mint: t.mint, symbol: t.symbol, name: t.name, image: t.image || null, price: t.priceUsd, change24h: t.change24h, liquidity: t.liquidity, g: growth[i] }))
    .filter((r) => r.g)
    .map(({ g, ...r }) => ({ ...r, holders: g!.holders, change24hHolders: g!.change24h, change7dHolders: g!.change7d, pct24h: g!.pct24h, pct7d: g!.pct7d, spark: g!.series.map((p) => p[1]) }));
  return { tokens: rows, checked: tokens.length, at: new Date().toISOString() };
}
