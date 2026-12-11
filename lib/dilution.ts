// Dilution: how much of a token's supply isn't trading yet, from CoinGecko markets.
import { cg, isStable } from "@/lib/cg";
import { coinIndex, coinIdForMint } from "@/lib/insights";
import { isWrapper } from "@/lib/universe";

const num = (v: unknown): number | null => { const n = Number(v); return v === null || v === undefined || !Number.isFinite(n) ? null : n; };
export const HIGH_FDV = 3;  // FDV at least 3 times market cap: most of the value is still locked
export const MIN_MCAP = 5_000_000;

function shape(c: any) {
  const circ = num(c.circulating_supply), total = num(c.total_supply), max = num(c.max_supply);
  const denom = total && total > 0 ? total : max && max > 0 ? max : null;
  const mc = num(c.market_cap), fdv = num(c.fully_diluted_valuation);
  return {
    circulating: circ, total, max,
    circulatingPct: circ !== null && denom ? Math.min(100, (circ / denom) * 100) : null,
    marketCap: mc, fdv,
    fdvRatio: mc && fdv && mc > 0 ? fdv / mc : null,
    lockedUsd: mc !== null && fdv !== null ? Math.max(0, fdv - mc) : null,
  };
}

export async function dilutionList() {
  const [{ byId }, markets] = await Promise.all([
    coinIndex(),
    cg<any[]>(`/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=150&page=1`, 1800),
  ]);
  const tokens = (markets || [])
    .filter((c) => { const m = byId.get(c.id); return m?.mint && m.solanaOnly && !isStable(String(c.symbol || ""), m.mint) && !isWrapper(String(c.symbol || "")); })
    .map((c) => ({ id: String(c.id), symbol: String(c.symbol || "").toUpperCase(), name: String(c.name || ""), image: typeof c.image === "string" ? c.image : null, mint: byId.get(c.id)!.mint!, price: num(c.current_price), ...shape(c) }))
    // A zero market cap or circulating supply means CoinGecko hasn't verified it, not that nothing circulates
    .filter((t) => (t.marketCap ?? 0) >= MIN_MCAP && (t.circulating ?? 0) > 0 && (t.circulatingPct !== null || t.fdvRatio !== null));
  return { tokens, highFdv: HIGH_FDV, minMarketCap: MIN_MCAP, at: new Date().toISOString() };
}

export async function dilutionToken(mint: string) {
  const id = await coinIdForMint(mint);
  if (!id) return { found: false as const };
  const m = await cg<any[]>(`/coins/markets?vs_currency=usd&ids=${encodeURIComponent(id)}`, 1800).catch(() => []);
  const c = Array.isArray(m) ? m[0] : null;
  if (!c) return { found: false as const };
  const s = shape(c);
  if (!(s.marketCap && s.marketCap > 0 && (s.circulating ?? 0) > 0)) return { found: false as const };
  return s.circulatingPct === null && s.fdvRatio === null ? { found: false as const } : { found: true as const, id, ...s };
}
