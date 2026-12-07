// Solana tokens CoinGecko listed in the last few days, with market data and a safety check.
import { cg, isStable } from "@/lib/cg";
import { coinIndex } from "@/lib/insights";
import { isWrapper } from "@/lib/universe";
import { realTop10 } from "@/lib/holders";

export const DAYS = 7;
const MAX_TOKENS = 40;
const PARALLEL = 6;
const num = (v: unknown): number | null => { const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN; return Number.isFinite(n) ? n : null; };
const authority = (v: unknown): boolean | null => (v === null || v === undefined || v === "unknown" ? null : v === false || v === "no" || v === "" ? false : true);

async function pool<T, R>(items: T[], fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: PARALLEL }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

// Home chain and Solana mint of a coin. The 6 hour coin index misses the newest
// listings, so those are looked up one by one.
export async function solanaMint(id: string, index: Awaited<ReturnType<typeof coinIndex>>): Promise<string | null> {
  const known = index.byId.get(id);
  if (known) return known.mint && known.solanaOnly ? known.mint : null;
  try {
    const c = await cg<any>(`/coins/${encodeURIComponent(id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`, 86400);
    const p = c?.platforms || {};
    const home = c?.asset_platform_id || Object.keys(p).find((k) => p[k]);
    return home === "solana" && typeof p.solana === "string" && p.solana ? p.solana : null;
  } catch { return null; }
}

export async function newListings() {
  const [list, index] = await Promise.all([cg<any[]>(`/coins/list/new`, 300), coinIndex()]);
  const since = Date.now() - DAYS * 86400_000;
  const recent = (list || [])
    .map((c) => ({ id: String(c.id), symbol: String(c.symbol || "").toUpperCase(), name: String(c.name || ""), at: (num(c.activated_at) ?? 0) * 1000 }))
    .filter((c) => c.at >= since && !isStable(c.symbol) && !isWrapper(c.symbol))
    .sort((a, b) => b.at - a.at);
  const scanned = recent.length;

  const mints = await pool(recent, (c) => solanaMint(c.id, index));
  const sol = recent.map((c, i) => ({ ...c, mint: mints[i] })).filter((c): c is typeof c & { mint: string } => !!c.mint).slice(0, MAX_TOKENS);
  if (!sol.length) return { tokens: [], scanned, days: DAYS, at: new Date().toISOString() };

  const markets = await cg<any[]>(`/coins/markets?vs_currency=usd&ids=${sol.map((c) => c.id).join(",")}&per_page=250&price_change_percentage=1h,24h`, 300).catch(() => []);
  const byId = new Map((markets || []).map((m) => [m.id, m]));

  const tokens = await pool(sol, async (c) => {
    const m = byId.get(c.id) || {};
    const [info, holders] = await Promise.all([
      cg<any>(`/onchain/networks/solana/tokens/${c.mint}/info`, 1800).catch(() => null),
      realTop10(c.mint, 1800).catch(() => null),
    ]);
    const a = info?.data?.attributes || {};
    const mintA = info ? authority(a.mint_authority) : null, freezeA = info ? authority(a.freeze_authority) : null;
    const honey = a.is_honeypot === true || a.is_honeypot === "yes" ? true : a.is_honeypot === false || a.is_honeypot === "no" ? false : null;
    const top10 = holders && holders.wallets ? holders.top10 : null;
    const checks = {
      mint: mintA === false ? "pass" : mintA ? "fail" : "unknown",
      freeze: freezeA === false ? "pass" : freezeA ? "fail" : "unknown",
      honeypot: honey === false ? "pass" : honey ? "fail" : "unknown",
      top10: top10 === null ? "unknown" : top10 >= 50 ? "fail" : top10 >= 30 ? "warn" : "pass",
    } as const;
    const states = Object.values(checks);
    return {
      id: c.id, symbol: c.symbol, name: c.name, mint: c.mint, listedAt: new Date(c.at).toISOString(),
      image: typeof m.image === "string" ? m.image : null,
      price: num(m.current_price), marketCap: num(m.market_cap), volume24h: num(m.total_volume),
      change1h: num(m.price_change_percentage_1h_in_currency), change24h: num(m.price_change_percentage_24h),
      gtScore: num(a.gt_score), top10, checks,
      verdict: states.includes("fail") ? "danger" : states.some((s) => s !== "pass") ? "caution" : "safe",
    };
  });
  return { tokens, scanned, days: DAYS, at: new Date().toISOString() };
}
