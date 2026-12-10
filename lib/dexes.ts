// Solana DEX volume share, built from the 200 busiest Solana pools on CoinGecko.
// CoinGecko has no per-DEX volume history, so "now" is the share of the last 6
// hours and the last hour compared with the share of the full 24 hours.
import { cg, toPoolRow } from "@/lib/cg";

export const PAGES = 10; // 20 pools a page
const FAMILIES: [RegExp, string, string][] = [
  [/^raydium/, "raydium", "Raydium"],
  [/^orca/, "orca", "Orca"],
  [/^meteora/, "meteora", "Meteora"],
  [/^pump/, "pumpswap", "PumpSwap"],
  [/^lifinity/, "lifinity", "Lifinity"],
  [/^phoenix/, "phoenix", "Phoenix"],
  [/^humidifi/, "humidifi", "HumidiFi"],
  [/^solfi/, "solfi", "SolFi"],
  [/^tessera/, "tessera", "Tessera V"],
  [/^zerofi/, "zerofi", "ZeroFi"],
  [/^obric/, "obric", "Obric"],
  [/^goonfi/, "goonfi", "GoonFi"],
];
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export interface DexShare {
  id: string; name: string; variants: string[];
  vol24: number; vol6: number; vol1: number;
  share24: number; share6: number; share1: number; momentum: number; // momentum: share6 - share24, in points
  pools: number; top: { symbol: string; mint: string; address: string; vol24: number } | null;
}

function family(dexId: string, dexName: string): { id: string; name: string } {
  for (const [re, id, name] of FAMILIES) if (re.test(dexId)) return { id, name };
  return { id: dexId, name: dexName || dexId };
}

export async function dexShares() {
  const pages = await Promise.all(Array.from({ length: PAGES }, (_, i) =>
    cg<any>(`/onchain/networks/solana/pools?include=dex&sort=h24_volume_usd_desc&page=${i + 1}`, 300).catch((e) => (i === 0 ? Promise.reject(e) : null))));
  const names = new Map<string, string>();
  const pools: any[] = [];
  for (const j of pages) {
    if (!j) continue;
    for (const inc of j.included || []) if (inc?.type === "dex" && inc.id) names.set(inc.id, String(inc.attributes?.name || inc.id));
    pools.push(...(j.data || []));
  }

  const by = new Map<string, DexShare & { _v: Set<string> }>();
  const excluded = { pools: 0, vol24: 0 };
  const seen = new Set<string>();
  for (const p of pools) {
    const row = toPoolRow(p);
    if (!row || seen.has(row.address)) continue;
    seen.add(row.address);
    const v = p.attributes?.volume_usd || {};
    const v24 = num(v.h24), v6 = num(v.h6), v1 = num(v.h1);
    // Wash-traded pools would hand a DEX share it didn't earn
    if (row.risks.some((r) => /fake volume|staged/i.test(r))) { excluded.pools++; excluded.vol24 += v24; continue; }
    const dexId = String(p.relationships?.dex?.data?.id || "unknown");
    const f = family(dexId, names.get(dexId) || "");
    let d = by.get(f.id);
    if (!d) { d = { id: f.id, name: f.name, variants: [], _v: new Set(), vol24: 0, vol6: 0, vol1: 0, share24: 0, share6: 0, share1: 0, momentum: 0, pools: 0, top: null }; by.set(f.id, d); }
    d._v.add(names.get(dexId) || dexId);
    d.vol24 += v24; d.vol6 += v6; d.vol1 += v1; d.pools++;
    if (!d.top || v24 > d.top.vol24) d.top = { symbol: row.symbol, mint: row.mint, address: row.address, vol24: v24 };
  }

  const list = [...by.values()];
  const t24 = list.reduce((a, d) => a + d.vol24, 0), t6 = list.reduce((a, d) => a + d.vol6, 0), t1 = list.reduce((a, d) => a + d.vol1, 0);
  const dexes: DexShare[] = list.map(({ _v, ...d }) => {
    const share24 = t24 ? (d.vol24 / t24) * 100 : 0, share6 = t6 ? (d.vol6 / t6) * 100 : 0, share1 = t1 ? (d.vol1 / t1) * 100 : 0;
    return { ...d, variants: [..._v].sort(), share24, share6, share1, momentum: share6 - share24 };
  }).sort((a, b) => b.vol24 - a.vol24);

  return { dexes, total: { vol24: t24, vol6: t6, vol1: t1 }, scanned: seen.size, poolsCounted: seen.size - excluded.pools, excluded, at: new Date().toISOString() };
}
