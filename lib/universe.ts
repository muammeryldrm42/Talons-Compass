// Token lists for Compass: trending pools, top volume, tokenized stocks,
// CoinGecko categories (sectors), and symbol resolution.
import { cg, cgMemo, toPoolRow, topPoolForMint, PoolRow, isStable, tokenImages, cleanImage } from "@/lib/cg";

// CoinGecko's symbols are lower case. Keep the issuer's spelling when the pool name has it
// (NVDAx, SPYx); every other symbol reads in capitals.
export function displaySymbol(cgSymbol: unknown, poolSymbol: string): string {
  const c = String(cgSymbol || "");
  if (poolSymbol && /^[A-Z0-9.]{2,}x$/.test(poolSymbol) && poolSymbol.toLowerCase() === c.toLowerCase()) return poolSymbol;
  return String(c || poolSymbol).toUpperCase();
}

// CoinGecko coin id -> registered Solana mint
export async function solanaMints(): Promise<Map<string, string>> {
  const all = await cgMemo<any[]>(`/coins/list?include_platform=true`, 6 * 3600 * 1000);
  const m = new Map<string, string>();
  for (const c of all || []) {
    const a = c?.platforms?.solana;
    if (a && typeof a === "string") m.set(c.id, a);
  }
  return m;
}

// Trending Solana pools, two pages, risky pools and stablecoins removed
export async function trendingTokens(limit: number): Promise<{ tokens: PoolRow[]; filtered: number }> {
  const pages = await Promise.all([1, 2].map((n) => cg<any>(`/onchain/networks/solana/trending_pools?duration=24h&include=base_token&page=${n}`, 120).catch(() => null)));
  const imgs = new Map<string, string>();
  for (const p of pages) tokenImages(p).forEach((v, k) => imgs.set(k, v));
  const all = dedupe(pages.flatMap((p) => p?.data || []), imgs);
  const rows = all.filter((r) => !r.risks.length && !isStable(r.symbol, r.mint));
  return { tokens: rows.slice(0, limit), filtered: all.length - rows.length };
}

// Stock memes: tokens whose pool is paired with a tokenized stock (SI / NVDAx) instead of SOL or USDC.
// CoinGecko's megafilter keeps pools whose quote token is a stock (rwa_stock preset), ranked by
// 24h trending like the Trending list, with the same risk and stablecoin filters.
// The preset only looks at the quote side, so the base side can be a stock or gold token too
// (TSLA / TSLAx from another issuer, XAUt0 / GLDx). Those are left out three ways:
// - xStocks (NVDAx) and Ondo (NVDAon) tickers
const STOCK_SYMBOL = /^[A-Z0-9.]{1,6}(x|on)$/;
// - mints CoinGecko files under a tokenized stock, gold, commodity or issuer category
const RWA_CATEGORY = /tokeniz|xstock|ondo|backpack-securities|bstock|stock-token|stocks-ecosystem|gold|silver|commodit/i;
async function rwaMints(): Promise<Set<string>> {
  const cats = await cgMemo<any[]>(`/coins/categories/list`, 24 * 3600 * 1000).catch(() => []);
  const ids = (cats || []).map((c) => String(c?.category_id || "")).filter((id) => id && RWA_CATEGORY.test(id)).slice(0, 16);
  const sol = await solanaMints();
  const out = new Set<string>();
  const pages = await Promise.all(ids.flatMap((id) => [1, 2].map((page) =>
    cgMemo<any[]>(`/coins/markets?vs_currency=usd&category=${encodeURIComponent(id)}&per_page=250&page=${page}`, 6 * 3600 * 1000).catch(() => []))));
  for (const list of pages) for (const c of list || []) { const m = sol.get(String(c?.id || "")); if (m) out.add(m); }
  return out;
}
// - a base priced within 20% of its stock quote: the pool pairs two versions of the same asset
const PEG_LOW = 0.8, PEG_HIGH = 1.25;
export async function stockMemeTokens(limit: number): Promise<{ tokens: PoolRow[]; filtered: number }> {
  // Empty pools (under $1K) are left out in the query itself, so the three pages hold tokens that can be listed
  const q = (page: number) => new URLSearchParams({ networks: "solana", quote_token_preset: "rwa_stock", sort: "h24_trending", reserve_in_usd_min: "1000", include: "base_token", page: String(page) }).toString();
  const [pages, rwa] = await Promise.all([
    Promise.all([1, 2, 3].map((n) => cg<any>(`/onchain/pools/megafilter?${q(n)}`, 120).catch((e) => (n === 1 ? Promise.reject(e) : null)))),
    rwaMints().catch(() => new Set<string>()),
  ]);
  const raw: any[] = pages.flatMap((p) => p?.data || []);
  const pegged = new Set<string>();
  for (const p of raw) {
    const a = p?.attributes || {};
    const base = Number(a.base_token_price_usd), quote = Number(a.quote_token_price_usd);
    const id: string = p?.relationships?.base_token?.data?.id || "";
    if (id.startsWith("solana_") && base > 0 && quote > 0 && base / quote >= PEG_LOW && base / quote <= PEG_HIGH) pegged.add(id.slice(7));
  }
  const imgs = new Map<string, string>();
  for (const p of pages) tokenImages(p).forEach((v, k) => imgs.set(k, v));
  const all = dedupe(raw, imgs).filter((r) => !STOCK_SYMBOL.test(r.symbol) && !rwa.has(r.mint) && !pegged.has(r.mint));
  // Stock memes are small pools by nature: the $50K low liquidity flag alone does not drop one here.
  // Every other flag does (fake volume, staged trading, fake liquidity, almost no liquidity, one-sided trading)
  const rows = all.filter((r) => !r.risks.some((x) => x !== "Low liquidity") && !isStable(r.symbol, r.mint));
  return { tokens: rows.slice(0, limit), filtered: all.length - rows.length };
}

// Dollar-pegged yield tokens, staked SOL and LP index tokens follow other
// assets, so a direction read on them says little about the sector.
const WRAPPERS = new Set(["jlp", "inf", "hsol", "lst"]);
export function isWrapper(symbol: string): boolean {
  const s = symbol.replace(/^\$/, "").toLowerCase();
  if (WRAPPERS.has(s)) return true;
  if (/usd|eur/.test(s)) return true;
  return s !== "sol" && s.length > 3 && s.endsWith("sol");
}

// Coins in a CoinGecko category that trade on Solana, by market cap, each
// mapped to its deepest Solana pool. Bridged coins whose Solana pool barely
// trades, risky pools and stablecoins are skipped.
export async function categoryTokens(category: string, limit: number): Promise<PoolRow[]> {
  const markets = await cg<any[]>(
    `/coins/markets?vs_currency=usd&category=${encodeURIComponent(category)}&order=market_cap_desc&per_page=100&page=1&price_change_percentage=24h`,
    600
  );
  const sol = await solanaMints();
  const candidates = (markets || []).filter((c) => sol.has(c.id) && !isStable(String(c.symbol || ""), sol.get(c.id)) && !isWrapper(String(c.symbol || "")));
  const out: PoolRow[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < candidates.length && i < 40 && out.length < limit; i += 10) {
    const batch = await Promise.all(candidates.slice(i, i + 10).map(async (c) => {
      const mint = sol.get(c.id)!;
      try { return { c, mint, pool: await topPoolForMint(mint) }; } catch { return { c, mint, pool: null }; }
    }));
    for (const { c, mint, pool } of batch) {
      if (!pool || pool.risks.length || pool.volume24h < 50_000 || seen.has(mint)) continue;
      seen.add(mint);
      out.push({ ...pool, mint, symbol: displaySymbol(c.symbol, pool.symbol), image: cleanImage(c.image) || pool.image });
      if (out.length >= limit) break;
    }
  }
  return out;
}

// One row per token: its deepest pool in the list
export function dedupe(raw: any[], imgs?: Map<string, string>): PoolRow[] {
  const byMint = new Map<string, PoolRow>();
  for (const p of raw) {
    const r = toPoolRow(p, imgs);
    if (!r) continue;
    const k = r.mint || r.address;
    const prev = byMint.get(k);
    if (!prev || r.liquidity > prev.liquidity) byMint.set(k, r);
  }
  return Array.from(byMint.values());
}

// Tokenized stocks on Solana (xStocks), from the CoinGecko category, each
// mapped to its deepest Solana pool.
export async function stockTokens(limit: number): Promise<(PoolRow & { stockName: string })[]> {
  const markets = await cg<any[]>(
    `/coins/markets?vs_currency=usd&category=xstocks-ecosystem&order=market_cap_desc&per_page=100&page=1&price_change_percentage=24h`,
    600
  );
  const all = await cgMemo<any[]>(`/coins/list?include_platform=true`, 6 * 3600 * 1000);
  const solAddr = new Map<string, string>();
  for (const c of all || []) {
    const a = c?.platforms?.solana;
    if (a && typeof a === "string") solAddr.set(c.id, a);
  }
  const picked = (markets || []).filter((c) => solAddr.has(c.id)).slice(0, limit);
  const rows = await Promise.all(
    picked.map(async (c) => {
      const mint = solAddr.get(c.id)!;
      let p: PoolRow | null = null;
      try { p = await topPoolForMint(mint); } catch { p = null; }
      if (!p) return null;
      return {
        ...p,
        mint,
        // The pool name keeps the issuer's spelling (NVDAx), CoinGecko's symbol is lower case
        symbol: displaySymbol(c.symbol, p.symbol),
        stockName: String(c.name || ""),
        image: cleanImage(c.image) || p.image,
        priceUsd: Number(c.current_price) || p.priceUsd,
        change24h: Number(c.price_change_percentage_24h ?? p.change24h) || 0,
      };
    })
  );
  return rows.filter(Boolean) as (PoolRow & { stockName: string })[];
}

// Top volume: coins listed on CoinGecko in the Solana ecosystem, ranked by 24h
// volume, each mapped to its deepest Solana pool. The raw onchain volume ranking
// is crowded with wash-traded pools of unlisted tokens, which this avoids.
// Stablecoins and pools that fail the risk checks are skipped.
export async function topVolumeTokens(limit: number): Promise<PoolRow[]> {
  const markets = await cg<any[]>(
    `/coins/markets?vs_currency=usd&category=solana-ecosystem&order=volume_desc&per_page=100&page=1&price_change_percentage=24h`,
    300
  );
  const all = await cgMemo<any[]>(`/coins/list?include_platform=true`, 6 * 3600 * 1000);
  const solAddr = new Map<string, string>();
  for (const c of all || []) {
    const a = c?.platforms?.solana;
    if (a && typeof a === "string") solAddr.set(c.id, a);
  }
  const candidates = (markets || []).filter((c) => solAddr.has(c.id) && !isStable(String(c.symbol || ""), solAddr.get(c.id)));
  const out: PoolRow[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < candidates.length && out.length < limit; i += 10) {
    const batch = await Promise.all(candidates.slice(i, i + 10).map(async (c) => {
      const mint = solAddr.get(c.id)!;
      try { return { c, mint, pool: await topPoolForMint(mint) }; } catch { return { c, mint, pool: null }; }
    }));
    for (const { c, mint, pool } of batch) {
      // Skip risky pools, and bridged tokens whose Solana pool barely trades
      if (!pool || pool.risks.length || pool.volume24h < 50_000 || seen.has(mint)) continue;
      seen.add(mint);
      out.push({ ...pool, mint, symbol: displaySymbol(c.symbol, pool.symbol), name: pool.name, image: cleanImage(c.image) || pool.image });
      if (out.length >= limit) break;
    }
  }
  return out;
}

// Symbol or name -> one token. CoinGecko-listed coins come first (by market cap
// rank), mapped to their registered Solana mint, so look-alike tokens with the
// same ticker are not picked. Falls back to onchain search, risky pools last.
export async function resolveSymbol(q: string): Promise<PoolRow | null> {
  const n = (x: string) => x.replace(/^\$/, "").trim().toLowerCase();
  try {
    const j = await cg<any>(`/search?query=${encodeURIComponent(q.slice(0, 64))}`, 3600);
    const coins: any[] = (j?.coins || []).filter((c: any) => n(String(c.symbol || "")) === n(q) || n(String(c.name || "")) === n(q));
    coins.sort((a, b) => (a.market_cap_rank ?? 1e9) - (b.market_cap_rank ?? 1e9));
    if (coins.length) {
      const all = await cgMemo<any[]>(`/coins/list?include_platform=true`, 6 * 3600 * 1000);
      const solAddr = new Map<string, string>();
      for (const c of all || []) { const a = c?.platforms?.solana; if (a && typeof a === "string") solAddr.set(c.id, a); }
      for (const c of coins.slice(0, 5)) {
        const m = solAddr.get(c.id);
        if (!m) continue;
        const pool = await topPoolForMint(m).catch(() => null);
        if (pool) return { ...pool, mint: m, symbol: displaySymbol(c.symbol, pool.symbol), image: pool.image || cleanImage(c.large || c.thumb) };
      }
    }
  } catch { /* fall back to onchain search */ }
  const j = await cg<any>(`/onchain/search/pools?query=${encodeURIComponent(q.slice(0, 64))}&network=solana&include=base_token&page=1`, 120);
  const imgs = tokenImages(j);
  // Group pools by mint and rank by total 24h volume across all of the token's pools.
  // A look-alike can inflate one pool's liquidity, but rarely real volume across many.
  const all = ((j?.data || []) as any[]).map((p) => toPoolRow(p, imgs)).filter(Boolean) as PoolRow[];
  const pool0 = all.filter((r) => n(r.symbol) === n(q));
  const byMint = new Map<string, { best: PoolRow; volume: number }>();
  for (const r of pool0.length ? pool0 : all) {
    const k = r.mint || r.address;
    const e = byMint.get(k);
    if (!e) byMint.set(k, { best: r, volume: r.volume24h });
    else { e.volume += r.volume24h; if (r.liquidity > e.best.liquidity) e.best = r; }
  }
  const ranked = Array.from(byMint.values()).sort((a, b) => (a.best.risks.length ? 1 : 0) - (b.best.risks.length ? 1 : 0) || b.volume - a.volume);
  return ranked[0]?.best || null;
}

// Biggest 24h movers that trade on Solana. CoinGecko's own top gainers and
// losers (all chains) are kept when the coin has a Solana mint; the Solana
// ecosystem category fills the list, since few global movers live on Solana.
// Each coin is mapped to its deepest Solana pool; thin or risky pools are skipped.
export async function moverTokens(side: "gainers" | "losers", limit: number): Promise<{ tokens: PoolRow[]; sources: string[] }> {
  const sol = await solanaMints();
  const sources: string[] = [];
  const byId = new Map<string, any>();
  try {
    const g = await cg<any>(`/coins/top_gainers_losers?vs_currency=usd&duration=24h&top_coins=all`, 300);
    const arr: any[] = (side === "gainers" ? g?.top_gainers : g?.top_losers) || [];
    for (const c of arr) {
      if (!sol.has(c.id)) continue;
      byId.set(c.id, { id: c.id, symbol: c.symbol, image: c.image, change: Number(c.usd_24h_change), volume: Number(c.usd_24h_vol) || 0 });
    }
    sources.push("top_gainers_losers");
  } catch { /* plan without this endpoint: the category below still works */ }
  const pages = await Promise.all([1, 2].map((p) =>
    cg<any[]>(`/coins/markets?vs_currency=usd&category=solana-ecosystem&order=volume_desc&per_page=250&page=${p}&price_change_percentage=24h`, 300).catch(() => [] as any[])
  ));
  for (const c of pages.flat()) {
    if (!c?.id || byId.has(c.id) || !sol.has(c.id)) continue;
    const ch = Number(c.price_change_percentage_24h);
    if (!Number.isFinite(ch)) continue;
    byId.set(c.id, { id: c.id, symbol: c.symbol, image: c.image, change: ch, volume: Number(c.total_volume) || 0 });
  }
  if (pages.flat().length) sources.push("solana-ecosystem");

  const ranked = Array.from(byId.values())
    .filter((c) => Number.isFinite(c.change) && c.volume >= 50_000 && !isStable(String(c.symbol || "")) && !isWrapper(String(c.symbol || "")))
    .filter((c) => (side === "gainers" ? c.change > 0 : c.change < 0))
    .sort((a, b) => (side === "gainers" ? b.change - a.change : a.change - b.change));

  const out: PoolRow[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < ranked.length && i < 60 && out.length < limit; i += 10) {
    const batch = await Promise.all(ranked.slice(i, i + 10).map(async (c) => {
      const mint = sol.get(c.id)!;
      try { return { c, mint, pool: await topPoolForMint(mint) }; } catch { return { c, mint, pool: null }; }
    }));
    for (const { c, mint, pool } of batch) {
      if (!pool || pool.risks.length || pool.volume24h < 50_000 || seen.has(mint)) continue;
      seen.add(mint);
      out.push({ ...pool, mint, symbol: displaySymbol(c.symbol, pool.symbol), change24h: c.change, image: cleanImage(c.image) || pool.image });
      if (out.length >= limit) break;
    }
  }
  return { tokens: out, sources };
}

// The Solana mint of a tokenized stock by its symbol (NVDAx, SPYx). These trade on
// several chains, so the Solana-native symbol search skips them.
export async function stockMintForSymbol(symbol: string): Promise<string | null> {
  const want = symbol.replace(/^\$/, "").toLowerCase();
  if (!/^[a-z0-9]{2,11}x$/.test(want)) return null;
  const markets = await cg<any[]>(
    `/coins/markets?vs_currency=usd&category=xstocks-ecosystem&order=market_cap_desc&per_page=100&page=1&price_change_percentage=24h`,
    600
  );
  const hit = (markets || []).find((c) => String(c?.symbol || "").toLowerCase() === want);
  if (!hit) return null;
  const all = await cgMemo<any[]>(`/coins/list?include_platform=true`, 6 * 3600 * 1000);
  const a = (all || []).find((c) => c?.id === hit.id)?.platforms?.solana;
  return typeof a === "string" && a ? a : null;
}
