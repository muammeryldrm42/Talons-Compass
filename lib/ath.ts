// How far popular Solana tokens are from their all-time high, from CoinGecko markets data.
import { cg, isStable } from "@/lib/cg";
import { coinIndex } from "@/lib/insights";
import { isWrapper } from "@/lib/universe";

export const MIN_MCAP = 10_000_000;
const LIMIT = 60;
const num = (v: unknown): number | null => { const n = Number(v); return Number.isFinite(n) ? n : null; };

export async function athList() {
  const [{ byId }, markets] = await Promise.all([
    coinIndex(),
    cg<any[]>(`/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=250&page=1&price_change_percentage=7d,30d`, 600),
  ]);
  const tokens = (markets || [])
    .map((c) => ({ c, meta: byId.get(c.id) }))
    // Solana-native only: coins bridged in from other chains have their real history elsewhere
    .filter(({ c, meta }) => meta?.mint && meta.solanaOnly && !isStable(String(c.symbol || ""), meta.mint) && !isWrapper(String(c.symbol || "")) && (num(c.market_cap) ?? 0) >= MIN_MCAP && (num(c.ath) ?? 0) > 0)
    .slice(0, LIMIT)
    .map(({ c, meta }) => {
      const price = num(c.current_price) ?? 0, ath = num(c.ath) ?? 0;
      return {
        id: String(c.id), symbol: String(c.symbol || "").toUpperCase(), name: String(c.name || ""), image: typeof c.image === "string" ? c.image : null,
        mint: meta!.mint!, price, marketCap: num(c.market_cap), rank: num(c.market_cap_rank),
        ath, athDate: typeof c.ath_date === "string" ? c.ath_date : null,
        fromAth: num(c.ath_change_percentage) ?? (ath ? (price / ath - 1) * 100 : null),
        toAth: price > 0 && ath > 0 ? (ath / price - 1) * 100 : null, // gain needed to get back to the high
        change24h: num(c.price_change_percentage_24h), change7d: num(c.price_change_percentage_7d_in_currency), change30d: num(c.price_change_percentage_30d_in_currency),
      };
    });
  return { tokens, minMarketCap: MIN_MCAP, at: new Date().toISOString() };
}
