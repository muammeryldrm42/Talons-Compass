// Stablecoins on Solana.
// Supply and flows: DefiLlama stablecoins API (free, no key). Live supply: Solana RPC.
// Prices (peg health) and global market caps: CoinGecko.
import { cg } from "@/lib/cg";
import { solanaMints } from "@/lib/universe";

const LLAMA = "https://stablecoins.llama.fi";
const RPC = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
const MIN_ON_SOLANA = 1_000_000;

async function llama<T>(path: string, revalidate: number): Promise<T> {
  const r = await fetch(`${LLAMA}${path}`, { next: { revalidate } });
  if (!r.ok) throw new Error(`DefiLlama ${r.status}`);
  return r.json() as Promise<T>;
}

// Sum every peg in a DefiLlama USD-valued map ({ peggedUSD, peggedEUR, ... })
const usdSum = (m: Record<string, number> | undefined) => Object.values(m || {}).reduce((a, v) => a + (Number(v) || 0), 0);

export interface StableRow {
  id: string; name: string; symbol: string; geckoId: string | null; pegType: string; mechanism: string | null;
  mint: string | null;
  onSolana: number;           // USD value circulating on Solana
  d1: number | null; d7: number | null; d30: number | null; // USD change
  globalSupply: number | null; // USD value circulating on all chains
  solanaShare: number | null;  // % of the coin's supply that lives on Solana
  price: number | null;        // CoinGecko price, peg check
  onchainSupply: number | null; // tokens minted on Solana (RPC), issuer treasury included
}

async function tokenSupply(mint: string): Promise<number | null> {
  try {
    const r = await fetch(RPC, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTokenSupply", params: [mint] }),
      next: { revalidate: 600 },
    });
    const j = await r.json();
    const v = Number(j?.result?.value?.uiAmountString ?? j?.result?.value?.uiAmount);
    return Number.isFinite(v) ? v : null;
  } catch { return null; }
}

export async function solanaStables() {
  const [assets, chains, mints] = await Promise.all([
    llama<any>(`/stablecoins?includePrices=true`, 1800),
    llama<any[]>(`/stablecoinchains`, 1800).catch(() => [] as any[]),
    solanaMints().catch(() => new Map<string, string>()),
  ]);

  const rows: StableRow[] = [];
  for (const a of assets?.peggedAssets || []) {
    const s = a?.chainCirculating?.Solana;
    if (!s) continue;
    const peg = String(a.pegType || "peggedUSD");
    const px = peg === "peggedUSD" ? 1 : Number(a.price) || null; // non-USD pegs are converted with their price
    if (!px) continue;
    const now = (Number(s.current?.[peg]) || 0) * px;
    if (now < MIN_ON_SOLANA) continue;
    const prev = (k: string) => (s[k]?.[peg] !== undefined ? (Number(s[k][peg]) || 0) * px : null);
    const p1 = prev("circulatingPrevDay"), p7 = prev("circulatingPrevWeek"), p30 = prev("circulatingPrevMonth");
    const global = (Number(a.circulating?.[peg]) || 0) * px || null;
    const gid = typeof a.gecko_id === "string" ? a.gecko_id : null;
    rows.push({
      id: String(a.id), name: String(a.name || a.symbol), symbol: String(a.symbol || ""), geckoId: gid, pegType: peg,
      mechanism: a.pegMechanism || null, mint: gid ? mints.get(gid) || null : null,
      onSolana: now, d1: p1 === null ? null : now - p1, d7: p7 === null ? null : now - p7, d30: p30 === null ? null : now - p30,
      globalSupply: global, solanaShare: global ? (now / global) * 100 : null,
      price: null, onchainSupply: null,
    });
  }
  rows.sort((a, b) => b.onSolana - a.onSolana);

  // CoinGecko prices and global market caps for the coins it lists
  const ids = rows.map((r) => r.geckoId).filter(Boolean).slice(0, 60) as string[];
  if (ids.length) {
    try {
      const m = await cg<any[]>(`/coins/markets?vs_currency=usd&ids=${ids.join(",")}&per_page=100&page=1`, 300);
      const by = new Map((m || []).map((c) => [c.id, c]));
      for (const r of rows) {
        const c = r.geckoId ? by.get(r.geckoId) : null;
        if (!c) continue;
        const p = Number(c.current_price);
        if (Number.isFinite(p) && p > 0) r.price = p;
      }
    } catch { /* prices are optional */ }
  }

  // Live onchain supply for the largest ones
  await Promise.all(rows.slice(0, 10).map(async (r) => { if (r.mint) r.onchainSupply = await tokenSupply(r.mint); }));

  // Where Solana ranks among chains
  const ranked = (chains || []).map((c) => ({ name: String(c.name), usd: usdSum(c.totalCirculatingUSD) })).sort((a, b) => b.usd - a.usd);
  const allChains = ranked.reduce((a, c) => a + c.usd, 0);
  const idx = ranked.findIndex((c) => c.name === "Solana");

  const total = rows.reduce((a, r) => a + r.onSolana, 0);
  const sum = (k: "d1" | "d7" | "d30") => rows.reduce((a, r) => a + (r[k] ?? 0), 0);
  return {
    rows,
    totals: {
      onSolana: total, d1: sum("d1"), d7: sum("d7"), d30: sum("d30"),
      rank: idx >= 0 ? idx + 1 : null,
      shareOfAll: allChains && idx >= 0 ? (ranked[idx].usd / allChains) * 100 : null,
      above: idx > 0 ? ranked[idx - 1].name : null,
    },
  };
}

// Daily total of stablecoins on Solana, plus the SOL price
export async function solanaStableHistory() {
  const [chart, mc] = await Promise.all([
    llama<any[]>(`/stablecoincharts/Solana`, 3600),
    cg<any>(`/coins/solana/market_chart?vs_currency=usd&days=730&interval=daily`, 3600).catch(() => null),
  ]);
  const cutoff = Date.now() - 730 * 86_400_000;
  const supply = (chart || [])
    .map((p) => [Number(p.date) * 1000, usdSum(p.totalCirculatingUSD)] as [number, number])
    .filter((p) => p[0] >= cutoff && p[1] > 0);
  // Weekly net flow: change in supply from one week to the next
  const weekly: [number, number][] = [];
  for (let i = supply.length - 1; i >= 7; i -= 7) weekly.push([supply[i][0], supply[i][1] - supply[i - 7][1]]);
  weekly.reverse();
  const price = ((mc?.prices || []) as any[]).map((p) => [Number(p[0]), Number(p[1])] as [number, number]).filter((p) => p[1] > 0);
  return { supply, weekly: weekly.slice(-52), price };
}
