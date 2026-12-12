// Compass Everywhere: the compact read the browser extension shows next to a
// token on any web page. Input is a cashtag symbol, a token mint or a pool address.
import { cg, topPoolForMint, isStable, toPoolRow, tokenImages, PoolRow, WSOL_MINT } from "@/lib/cg";
import { readPool } from "@/lib/read";
import { readSummary } from "@/lib/summary";
import { nativeCoinsForSymbol } from "@/lib/insights";
import { stockMintForSymbol } from "@/lib/universe";

export const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const SYMBOL = /^\$?[A-Za-z][A-Za-z0-9]{0,11}$/;

export async function fromAddress(addr: string): Promise<PoolRow | null> {
  // A token mint first, then a pool address (DexScreener and GeckoTerminal links use pools)
  const asMint = await topPoolForMint(addr).catch(() => null);
  if (asMint && (asMint.mint === addr || addr === WSOL_MINT)) return asMint;
  try {
    const j = await cg<any>(`/onchain/networks/solana/pools/${addr}?include=base_token`, 3600);
    const row = j?.data ? toPoolRow(j.data, tokenImages(j)) : null;
    if (row?.mint) return (await topPoolForMint(row.mint).catch(() => null)) || row;
  } catch { /* not a pool either */ }
  return asMint;
}

export async function fromSymbol(sym: string): Promise<PoolRow | null> {
  const s = sym.replace(/^\$/, "").toUpperCase();
  if (s === "SOL") return topPoolForMint(WSOL_MINT);
  // Only coins CoinGecko lists with Solana as their home chain: a cashtag never
  // lands on an unlisted look-alike or on a coin bridged in from another chain
  for (const c of (await nativeCoinsForSymbol(s)).slice(0, 3)) {
    const pool = await topPoolForMint(c.mint).catch(() => null);
    if (pool) return { ...pool, mint: c.mint };
  }
  // Tokenized stocks (NVDAx) live on several chains: look them up in CoinGecko's xStocks list
  const stock = await stockMintForSymbol(s).catch(() => null);
  if (stock) return topPoolForMint(stock).catch(() => null);
  return null;
}

export async function badge(q: string, origin: string) {
  const isAddr = ADDR.test(q);
  const pool = isAddr ? await fromAddress(q) : await fromSymbol(q);
  if (!pool || !pool.mint) return { found: false as const, q };
  const symbol = pool.mint === WSOL_MINT ? "SOL" : pool.symbol;
  if (isStable(symbol, pool.mint)) return { found: false as const, q, reason: "stablecoin" };
  let read: any = null, summary = "";
  try {
    const r = await readPool(pool.address, pool.mint);
    if (r.overall.tfAvailable) {
      read = {
        dir: r.overall.dir, strong: r.overall.strong, score: Math.round(r.overall.score * 100) / 100,
        tf: Object.fromEntries(r.timeframes.map((t) => [t.tf, t.ok ? t.dir : null])),
      };
      summary = readSummary(r.timeframes, r.overall);
    }
  } catch { /* no read, still show the token */ }
  return {
    found: true as const, q,
    symbol, name: pool.name.split(" / ")[0] || symbol, mint: pool.mint, pool: pool.address, image: pool.image,
    price: pool.priceUsd, change24h: pool.change24h, liquidity: pool.liquidity, marketCap: pool.marketCap ?? null, fdv: pool.fdv ?? null, risky: pool.risks.length > 0, risks: pool.risks,
    read, summary,
    url: `${origin}/token/${pool.mint}`,
  };
}
