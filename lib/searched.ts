// The coins people search most on CoinGecko right now, kept to Solana-native tokens.
import { cg, isStable } from "@/lib/cg";
import { coinIndex } from "@/lib/insights";
import { solanaMint } from "@/lib/newlistings";

const num = (v: unknown): number | null => { const n = typeof v === "string" ? parseFloat(v.replace(/[$,]/g, "")) : typeof v === "number" ? v : NaN; return Number.isFinite(n) ? n : null; };

export async function mostSearched() {
  const [j, index] = await Promise.all([cg<any>(`/search/trending?show_max=coins`, 300), coinIndex()]);
  const all: any[] = (j?.coins || []).map((c: any) => c?.item).filter(Boolean);
  const mints = await Promise.all(all.map((c) => solanaMint(String(c.id), index).catch(() => null)));
  const tokens = all
    .map((c, i) => ({ c, i, mint: mints[i] }))
    .filter(({ c, mint }) => mint && !isStable(String(c.symbol || ""), mint))
    .map(({ c, i, mint }) => {
      const d = c.data || {};
      return {
        id: String(c.id), symbol: String(c.symbol || "").toUpperCase(), name: String(c.name || ""), mint: mint!,
        image: typeof c.large === "string" ? c.large : typeof c.small === "string" ? c.small : null,
        searchRank: i + 1, marketCapRank: num(c.market_cap_rank),
        price: num(d.price), change24h: num(d.price_change_percentage_24h?.usd), marketCap: num(d.market_cap), volume24h: num(d.total_volume),
      };
    });
  return { tokens, totalTrending: all.length, at: new Date().toISOString() };
}
