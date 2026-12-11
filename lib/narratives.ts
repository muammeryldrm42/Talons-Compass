// Narratives: CoinGecko onchain categories (AI, cat coins, dog coins, political
// coins, launchpads...) with their volume change, narrowed to Solana pools.
// Categories span every chain; the Solana part is taken from each category's pools.
import { cg, tokenImages, PoolRow, isStable } from "@/lib/cg";
import { dedupe } from "@/lib/universe";

const num = (v: unknown): number | null => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const SKIP = /stable|wrapped|bridged|liquid staking|\blst\b|lending|yield|real world|rwa/i;
export const CAT_ID = /^[a-z0-9-]{1,80}$/;

export interface Narrative {
  id: string; name: string; description: string;
  change: { h1: number | null; h6: number | null; h12: number | null; h24: number | null };
  volume24h: number | null; fdv: number | null; liquidity: number | null; txs: number | null;
  solana: { pools: number; volume: number; share: number | null; tokens: { symbol: string; mint: string; image: string | null; change24h: number; volume24h: number }[] };
}

// Solana pools of one category, deepest pool per token, risky pools out
export async function categorySolanaPools(id: string): Promise<{ rows: PoolRow[]; totalVolume: number }> {
  const j = await cg<any>(`/onchain/categories/${id}/pools?sort=h24_volume_usd_desc&include=base_token&page=1`, 900);
  const all: any[] = j?.data || [];
  const totalVolume = all.reduce((a, p) => a + (num(p?.attributes?.volume_usd?.h24 ?? p?.attributes?.h24_volume_usd) ?? 0), 0);
  const sol = all.filter((p) => String(p?.id || "").startsWith("solana_") || p?.relationships?.network?.data?.id === "solana");
  // toPoolRow reads volume_usd.h24; this endpoint may report h24_volume_usd instead
  for (const p of sol) {
    const a = p.attributes || {};
    if (!a.volume_usd && a.h24_volume_usd !== undefined) a.volume_usd = { h24: a.h24_volume_usd };
  }
  const rows = dedupe(sol, tokenImages(j)).filter((r) => !r.risks.length && !isStable(r.symbol, r.mint));
  return { rows, totalVolume };
}

export async function narratives() {
  const [byChange, byVolume] = await Promise.all([
    cg<any>(`/onchain/categories?sort=h6_volume_percentage_desc&page=1`, 900).catch(() => null),
    cg<any>(`/onchain/categories?sort=h24_volume_usd_desc&page=1`, 900).catch(() => null),
  ]);
  if (!byChange && !byVolume) throw new Error("CoinGecko onchain categories are unavailable (Analyst plan or higher needed)");
  const seen = new Map<string, any>();
  for (const c of [...(byVolume?.data || []), ...(byChange?.data || [])]) if (c?.id && !seen.has(c.id)) seen.set(c.id, c);

  const base = Array.from(seen.values())
    .filter((c) => CAT_ID.test(c.id) && !SKIP.test(`${c?.attributes?.name || ""} ${c.id}`))
    .map((c) => {
      const a = c.attributes || {};
      const vc = a.volume_change_percentage || {};
      return {
        id: String(c.id), name: String(a.name || c.id), description: typeof a.description === "string" ? a.description.replace(/\s+/g, " ").trim().slice(0, 240) : "",
        change: { h1: num(vc.h1), h6: num(vc.h6), h12: num(vc.h12), h24: num(vc.h24) },
        volume24h: num(a.h24_volume_usd), fdv: num(a.fdv_usd), liquidity: num(a.reserve_in_usd), txs: num(a.h24_tx_count),
      };
    })
    .filter((c) => (c.volume24h ?? 0) >= 250_000)
    .sort((a, b) => (b.volume24h ?? 0) - (a.volume24h ?? 0))
    .slice(0, 36);

  // Which of them actually trade on Solana
  const out: Narrative[] = [];
  let i = 0;
  const worker = async () => {
    while (i < base.length) {
      const c = base[i++];
      try {
        const { rows, totalVolume } = await categorySolanaPools(c.id);
        if (rows.length < 3) continue;
        const vol = rows.reduce((a, r) => a + r.volume24h, 0);
        out.push({
          ...c,
          solana: {
            pools: rows.length, volume: vol, share: totalVolume > 0 ? Math.min(100, (vol / totalVolume) * 100) : null,
            tokens: rows.slice(0, 6).map((r) => ({ symbol: r.symbol, mint: r.mint, image: r.image, change24h: r.change24h, volume24h: r.volume24h })),
          },
        });
      } catch { /* skip this category */ }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  // Heating up first: biggest 24h volume gain, then size
  out.sort((a, b) => (b.change.h24 ?? -1e9) - (a.change.h24 ?? -1e9));
  return { narratives: out, scanned: base.length };
}
