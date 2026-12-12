// Server-side CoinGecko Pro API client. The key never reaches the browser.
const BASE = "https://pro-api.coingecko.com/api/v3";

export class CgError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function hasKey(): boolean {
  return !!process.env.COINGECKO_API_KEY;
}

// CoinGecko sends some token names and symbols HTML escaped ("W&amp;K"). React escapes text
// itself, so turn the common entities back into characters once, here.
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
// Direction overrides and invisible marks let a token name show different text than it holds
// (an RTL override turns "LAED ON" into "NO DEAL"), so they are removed from everything CoinGecko returns
const HIDDEN_MARKS = /[\u061C\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
export function unescapeText(v: string): string {
  v = v.replace(HIDDEN_MARKS, "");
  if (v.indexOf("&") < 0) return v;
  return v.replace(/&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|amp|lt|gt|quot|apos|nbsp);/g, (m, e: string) => {
    if (e[0] !== "#") return ENT[e];
    const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : m;
  }).replace(HIDDEN_MARKS, "");
}
export function unescapeDeep<T>(x: T): T {
  if (typeof x === "string") return unescapeText(x) as unknown as T;
  if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) x[i] = unescapeDeep(x[i]); return x; }
  if (x && typeof x === "object") { for (const k of Object.keys(x)) (x as any)[k] = unescapeDeep((x as any)[k]); return x; }
  return x;
}

// Rate limit retries: two more tries, honoring Retry-After but never waiting long inside a request
const RETRIES_429 = 2;
function retryWait(res: Response, i: number): number {
  const ra = Number(res.headers.get("retry-after"));
  const base = Number.isFinite(ra) && ra > 0 ? ra * 1000 : 800 * (i + 1);
  return Math.min(2500, base) + Math.floor(Math.random() * 300);
}

export async function cg<T = any>(path: string, revalidate = 60): Promise<T> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new CgError("COINGECKO_API_KEY is not set", 500);
  const get = () => fetch(`${BASE}${path}`, {
    headers: { "x-cg-pro-api-key": key, accept: "application/json" },
    next: { revalidate },
  });
  // A connection CoinGecko closes midway ("other side closed") is retried once before it counts as a failure
  let res = await get().catch(() => new Promise((r) => setTimeout(r, 300)).then(get));
  // A burst of visitors can hit the per-minute rate limit: wait briefly and ask once more
  for (let i = 0; i < RETRIES_429 && res.status === 429; i++) {
    await res.body?.cancel().catch(() => {});
    await new Promise((r) => setTimeout(r, retryWait(res, i)));
    res = await get();
  }
  if (!res.ok) {
    let msg = `CoinGecko ${res.status}`;
    try {
      const j = await res.json();
      msg = j?.status?.error_message || j?.error || msg;
    } catch { /* keep default */ }
    throw new CgError(msg, res.status);
  }
  return unescapeDeep(await res.json()) as T;
}

// Large responses (over the 2MB data cache limit) are cached in memory instead.
const memo = new Map<string, { at: number; data: any }>();
export async function cgMemo<T = any>(path: string, ttlMs: number): Promise<T> {
  const hit = memo.get(path);
  if (hit && Date.now() - hit.at < ttlMs) return hit.data as T;
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new CgError("COINGECKO_API_KEY is not set", 500);
  const get = () => fetch(`${BASE}${path}`, {
    headers: { "x-cg-pro-api-key": key, accept: "application/json" },
    cache: "no-store",
  });
  // A connection CoinGecko closes midway ("other side closed") is retried once before it counts as a failure
  let res = await get().catch(() => new Promise((r) => setTimeout(r, 300)).then(get));
  for (let i = 0; i < RETRIES_429 && res.status === 429; i++) {
    await res.body?.cancel().catch(() => {});
    await new Promise((r) => setTimeout(r, retryWait(res, i)));
    res = await get();
  }
  if (!res.ok) throw new CgError(`CoinGecko ${res.status}`, res.status);
  const data = unescapeDeep(await res.json());
  memo.set(path, { at: Date.now(), data });
  return data as T;
}

export const WSOL_MINT = "So11111111111111111111111111111111111111112";

export interface PoolRow {
  address: string;
  name: string;
  symbol: string;
  mint: string;
  dex: string;
  priceUsd: number;
  change24h: number;
  volume24h: number;
  liquidity: number;
  createdAt: string | null;
  buyers24: number;
  sellers24: number;
  uniqueTraders24?: number | null; // distinct wallets that traded in 24h; buyers + sellers counts a wallet that did both twice
  trades24?: number | null;        // buys plus sells in 24h
  risks: string[];
  image: string | null;
  marketCap?: number | null; // CoinGecko's market cap, when it knows the circulating supply
  fdv?: number | null;       // fully diluted value: price times total supply
}

// Red flags seen on wash-traded or honeypot pools
export const RISK_MIN_LIQUIDITY = 50_000;
const RISK_MAX_VOL_TO_LIQ = 50;
const RISK_MIN_SELLER_SHARE = 0.1;
const RISK_MIN_VOL_FOR_WALLETS = 1_000_000;  // only judge volume per wallet on pools trading $1M+
const RISK_MAX_VOL_PER_WALLET = 1_000_000;   // real pools average far below $1M per trading wallet
const RISK_MIN_VOL_FEW_WALLETS = 50_000;     // a pool trading this much in a day has more than a few wallets
const RISK_MAX_WALLETS_FOR_VOL = 5;
const RISK_NEW_POOL_DAYS = 7;                // pools younger than this get the stricter wallet check
const RISK_NEW_POOL_MIN_WALLETS = 50;          // a real new pool trading $50K+ a day has far more wallets
const RISK_MAX_DAY_GAIN_PCT = 50_000;         // 500x in a day: a staged price, not trading
const RISK_FAKE_LIQ_MIN = 250_000;           // only judge the liquidity to value ratio on sizable pools
const RISK_FAKE_LIQ_SHARE = 0.8;             // a pool worth 80%+ of the whole token holds nearly all its supply
const RISK_FAKE_LIQ_DAYS = 30;
const RISK_BOT_MIN_TRADES = 1_000;           // only judge trades per wallet on pools with this many trades a day
const RISK_BOT_TRADES_PER_WALLET = 100;      // real traders average a few trades a day; a bot cycling a pool makes hundreds               // old pools of minted on demand assets (stock tokens) can hold most supply
// Stablecoins, pegged assets and gold tokens: a Buy or Sell read on them means nothing.
// The list covers every stablecoin DefiLlama tracks on Solana with $1M or more circulating (Dec 2026).
const STABLES = new Set([
  "usdc", "usdt", "usdg", "pyusd", "usd1", "usds", "usde", "fdusd", "dai", "usdh", "uxd", "eurc", "eurcv", "usdy", "ausd", "paxg", "xaut",
  "usdgo", "sofid", "ousd", "usx", "cash", "squsd", "usd.infra", "jupusd", "cfusd", "usdb", "usdtb", "usdpt", "usdk", "moveusd", "sbc",
  "hyusd", "usdv", "lavausd", "usdu", "apxusd", "eusd", "usdky", "pusd", "europ", "usdcv", "usdp", "usd+", "vchf",
]);
// Stablecoins whose ticker is also a common word (M, XO, YU) are matched by mint only, so a meme coin of that name still gets read
const STABLE_MINTS = new Set([
  "CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH", "72puLt71H93Z9CzHuBRTwFpL4TG3WZUhnoCC7p8gxigu", "APhcqtzE73es3KAGiVksZFMLGwJDiAey5qZKUrQHEHfS",
  "ousd2mJsPEckLHcSCDxyKD7NDGARZcfLbDZkKiatYHB", "6FrrzDk5mQARGc1TDYoyVnSyRdds1t4PbtohCD6p3tgG", "dawn7ZUF7h7anFuEsDdAU1Y3HYwikwqNMAENZsQJdNL",
  "JuprjznTrTSp2UFa3ZBUFgwdAmtZCq4MQCwysN55USD", "8yXrtJ54jZtE84xEBzTESKuegjcAkAuDrdAhRd8i8n3T", "xoUSDq85Rjsb6SbUwJyreFgeWQvxdkT7R3c3g7s6p5Y",
  "HVWf8JmLoHs99Lw8Psf3fyqAtA4crWxCPkrmSdNjhNH3", "DBAzBUXaLj1qANCseUPZz4sp9F8d2sc78C4vKjhbTGMA", "5YMkXAYccHSGnHn9nob9xEvv6Pvka9DZWH7nTbotTu9E",
  "USDvUSpnhCr9yBgj3UyVrD239HRUv4RsHwH2FxsWuMk", "9zNQRsGLjNKwCUU5Gq5LR8beUCPzQMVMqKAi3SSZh54u", "9ckR7pPPvyPadACDTzLwK2ZAEeUJ3qGSnzPs8bVaHrSy",
  "HAYQtfJEQ9DbDbaHEhxfGsWbSZ3ywthdsVB3PuB72DYe", "YUYAiJo8KVbnc6Fb6h3MnH2VGND4uGWDH4iLnw7DLEu", "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA",
  "HQMYCZTDq9g3oZejDRUeQsFtLKgyfvBpD3yHaTnain3L", "euro5sNHrZC2wu2RoLvy6xxoVMc3Qnd1vjxoWf4MftA", "DghpMkatCiUsofbTmid3M3kAbDTPqDwKiYHnudXeGG52",
  "HVbpJAQGNpkgBaYBZQBR1t7yFdvaYVp2vCQQfKKEN4tM", "usdsfJbX78ktZUnoRC7dwvvQz7xH3WdkpGne76gdUia", "mzeroXDoBpRVhnEXBra27qzAMdxgpWVY3DzQW7xMVJp",
  "AhhdRu5YZdjVkKR3wbnUDaymVQL2ucjMQ63sZ3LFHsch", "USDH1SM1ojwWUga67PGrgFWUHibbjqMvuMaDkRJTgkX", "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH",
  "USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB", "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", "DEkqHyPN7GMRJ5cArtQFAWefqbZb33Hyf6s5iCwjEonT",
  "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
]);

export function riskFlags(r: { liquidity: number; volume24h: number; buyers24: number; sellers24: number; uniqueTraders24?: number | null; trades24?: number | null; change24h?: number; createdAt?: string | null; fdv?: number | null }): string[] {
  const flags: string[] = [];
  if ((r.change24h ?? 0) <= -90) flags.push(`Price fell ${Math.abs(Math.round(r.change24h!))}% in 24 hours`);
  if (r.liquidity < RISK_MIN_LIQUIDITY) flags.push(r.liquidity < 1000 ? "Almost no liquidity in the pool" : "Low liquidity");
  if (r.liquidity >= 1000 && r.volume24h / r.liquidity > RISK_MAX_VOL_TO_LIQ) flags.push(`24h volume is ${Math.round(r.volume24h / r.liquidity).toLocaleString("en-US")}x the liquidity, a sign of fake volume`);
  else if (r.liquidity < 1000 && r.volume24h > 100_000) flags.push("Large trading volume on an empty pool, a sign of fake volume");
  // A handful of wallets trading hundreds of millions: the volume (and often the liquidity) is staged
  // CoinGecko's distinct wallet count when the pool reports it; otherwise buyers plus sellers
  const traders = r.uniqueTraders24 && r.uniqueTraders24 > 0 ? r.uniqueTraders24 : r.buyers24 + r.sellers24;
  if (traders > 0 && r.volume24h >= RISK_MIN_VOL_FOR_WALLETS && r.volume24h / traders > RISK_MAX_VOL_PER_WALLET && !flags.some((f) => /fake volume/.test(f)))
    flags.push(`$${Math.round(r.volume24h / 1e6).toLocaleString("en-US")}M traded in 24h by only ${traders} ${traders === 1 ? "wallet" : "wallets"}, a sign of fake volume`);
  // A bot trading a pool with itself: tens of thousands of dollars, a handful of wallets
  else if (traders > 0 && traders <= RISK_MAX_WALLETS_FOR_VOL && r.volume24h >= RISK_MIN_VOL_FEW_WALLETS && !flags.some((f) => /fake volume/.test(f)))
    flags.push(`$${r.volume24h >= 1e6 ? `${(r.volume24h / 1e6).toFixed(1)}M` : `${Math.round(r.volume24h / 1000).toLocaleString("en-US")}K`} traded in 24h by only ${traders} ${traders === 1 ? "wallet" : "wallets"}, a sign of fake volume`);
  // A new pool that a handful of wallets trade heavily, or whose price rose hundreds of times in a
  // day: token farms stage both, then pull the liquidity
  const ageDays = r.createdAt ? (Date.now() - Date.parse(r.createdAt)) / 86400_000 : null;
  if (ageDays !== null && ageDays < RISK_NEW_POOL_DAYS && traders > 0 && traders < RISK_NEW_POOL_MIN_WALLETS && r.volume24h >= RISK_MIN_VOL_FEW_WALLETS && !flags.some((f) => /fake volume|staged/.test(f)))
    flags.push(`Only ${traders} wallets traded this ${ageDays < 1 ? "day-old" : "new"} pool for $${r.volume24h >= 1e6 ? `${(r.volume24h / 1e6).toFixed(1)}M` : `${Math.round(r.volume24h / 1000).toLocaleString("en-US")}K`} in 24h, a sign of staged trading`);
  // Thousands of trades from a few dozen wallets: bots buying and selling to each other
  const uniq = r.uniqueTraders24 && r.uniqueTraders24 > 0 ? r.uniqueTraders24 : null;
  if (uniq && r.trades24 && r.trades24 >= RISK_BOT_MIN_TRADES && r.trades24 / uniq >= RISK_BOT_TRADES_PER_WALLET && r.volume24h >= RISK_MIN_VOL_FEW_WALLETS && !flags.some((f) => /fake volume|staged/.test(f)))
    flags.push(`${r.trades24.toLocaleString("en-US")} trades in 24h from only ${uniq.toLocaleString("en-US")} ${uniq === 1 ? "wallet" : "wallets"} (${Math.round(r.trades24 / uniq)} each), a sign of fake volume from trading bots`);
  if ((r.change24h ?? 0) >= RISK_MAX_DAY_GAIN_PCT)
    flags.push(`Price up ${Math.round(r.change24h! / 100).toLocaleString("en-US")}x in 24 hours, too fast for real trading`);
  // A pool that holds nearly the whole supply: its "liquidity" is the token priced by itself, not cash
  if (r.fdv && r.fdv > 0 && ageDays !== null && ageDays < RISK_FAKE_LIQ_DAYS && r.liquidity >= RISK_FAKE_LIQ_MIN && r.liquidity >= r.fdv * RISK_FAKE_LIQ_SHARE)
    flags.push(`$${r.liquidity >= 1e6 ? `${Math.round(r.liquidity / 1e6).toLocaleString("en-US")}M` : `${Math.round(r.liquidity / 1000)}K`} of liquidity is ${Math.min(100, Math.round((r.liquidity / r.fdv) * 100))}% of the token's whole value, a sign of fake liquidity`);
  if (r.buyers24 >= 50 && r.sellers24 / r.buyers24 < RISK_MIN_SELLER_SHARE) flags.push(`${r.buyers24.toLocaleString("en-US")} buyers but only ${r.sellers24} sellers in 24h, holders may not be able to sell`);
  return flags;
}

export const isStable = (symbol: string, mint?: string | null) =>
  (!!mint && STABLE_MINTS.has(mint)) || STABLES.has(String(symbol || "").replace(/^\$/, "").toLowerCase());

// Token logos from a response fetched with include=base_token: mint -> image URL
export function tokenImages(j: any): Map<string, string> {
  const m = new Map<string, string>();
  for (const t of j?.included || []) {
    if (t?.type !== "token" || typeof t?.id !== "string" || !t.id.startsWith("solana_")) continue;
    const url = cleanImage(t?.attributes?.image_url);
    if (url) m.set(t.id.slice(7), url);
  }
  return m;
}

// CoinGecko returns "missing.png" when a token has no logo
export function cleanImage(u: unknown): string | null {
  if (typeof u !== "string" || !/^https:\/\//.test(u) || /missing/i.test(u)) return null;
  return u;
}

// Normalizes a CoinGecko onchain pool object.
export function toPoolRow(p: any, images?: Map<string, string>): PoolRow | null {
  const a = p?.attributes;
  if (!a?.address) return null;
  const baseId: string = p?.relationships?.base_token?.data?.id || "";
  const mint = baseId.startsWith("solana_") ? baseId.slice(7) : "";
  const name: string = a.name || "";
  // Wrapped SOL is SOL to anyone reading the list
  const symbol = mint === WSOL_MINT ? "SOL" : name.split("/")[0]?.trim() || name;
  const row: PoolRow = {
    address: a.address,
    name,
    symbol,
    mint,
    dex: p?.relationships?.dex?.data?.id || "",
    priceUsd: Number(a.base_token_price_usd) || 0,
    change24h: Number(a.price_change_percentage?.h24) || 0,
    volume24h: Number(a.volume_usd?.h24) || 0,
    liquidity: Number(a.reserve_in_usd) || 0,
    createdAt: a.pool_created_at || null,
    buyers24: Number(a.transactions?.h24?.buyers) || 0,
    sellers24: Number(a.transactions?.h24?.sellers) || 0,
    uniqueTraders24: Number(a.transactions?.h24?.unique_traders) || null,
    trades24: (Number(a.transactions?.h24?.buys) || 0) + (Number(a.transactions?.h24?.sells) || 0) || null,
    risks: [],
    image: (mint && images?.get(mint)) || null,
    marketCap: Number(a.market_cap_usd) || null,
    fdv: Number(a.fdv_usd) || null,
  };
  row.risks = riskFlags({ ...row, fdv: Number(a.fdv_usd) || null });
  return row;
}

// Copycats: tokens launched this week that share a name with another mint in the same list.
// Token farms launch many coins under one name; the flag goes on each of them
export function markCopycats<T extends { symbol: string; mint: string; createdAt: string | null; risks: string[] }>(rows: T[]): T[] {
  const WEEK = 7 * 86400_000;
  const recent = (t: T) => !!t.createdAt && Date.now() - Date.parse(t.createdAt) <= WEEK;
  const mintsByName = new Map<string, Set<string>>();
  for (const t of rows) {
    const k = String(t.symbol || "").toUpperCase();
    if (!k || !t.mint || !recent(t)) continue;
    if (!mintsByName.has(k)) mintsByName.set(k, new Set());
    mintsByName.get(k)!.add(t.mint);
  }
  for (const t of rows) {
    const n = mintsByName.get(String(t.symbol || "").toUpperCase());
    if (n && n.size > 1 && recent(t)) t.risks = [...(t.risks || []), `${n.size} different tokens named ${t.symbol} launched this week, a copycat pattern common in rug pulls`];
  }
  return rows;
}

// Picks the deepest pool for a token mint on Solana.
export async function topPoolForMint(mint: string, knownPool?: string | null): Promise<PoolRow | null> {
  let j = await cg<any>(`/onchain/networks/solana/tokens/${mint}/pools?include=base_token&page=1`, 3600);
  // A token minutes old often has no pools listed yet. That empty answer must not stay cached for an hour,
  // so it is asked again through an address cached for 30 seconds
  if (!(j?.data || []).length) j = await cg<any>(`/onchain/networks/solana/tokens/${mint}/pools?page=1`, 30).catch(() => j);
  // Still nothing: a pool the caller already knows (Live launches gets it from the launch stream) is read directly,
  // and used only if this token is really its base token
  if (!(j?.data || []).length && knownPool && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(knownPool)) {
    const one = await cg<any>(`/onchain/networks/solana/pools/${knownPool}?include=base_token`, 30).catch(() => null);
    const row = one?.data ? toPoolRow(one.data, tokenImages(one)) : null;
    if (row && row.mint === mint) return row;
  }
  const imgs = tokenImages(j);
  const rows = ((j?.data || []) as any[]).map((p) => toPoolRow(p, imgs)).filter(Boolean) as PoolRow[];
  // Keep pools where this token is the base, so OHLCV is quoted in this token.
  const own = rows.filter((r) => r.mint === mint);
  const list = own.length ? own : rows;
  list.sort((a, b) => b.liquidity - a.liquidity);
  return list[0] || null;
}

export function errorJson(e: unknown) {
  const status = e instanceof CgError ? e.status : 500;
  const message = e instanceof Error ? e.message : "Unknown error";
  return Response.json({ error: message, missingKey: !hasKey() }, { status: status >= 400 ? status : 500 });
}
