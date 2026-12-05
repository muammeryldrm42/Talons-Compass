import { cg, CgError, errorJson } from "@/lib/cg";
import { isOnCurve } from "@/lib/solanaAddress";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// "no" means revoked; an address or "yes" means someone still holds it
function authority(v: unknown): boolean | null {
  if (v === null || v === undefined || v === "unknown") return null;
  if (v === false || v === "no" || v === "") return false;
  return true;
}
function honeypot(v: unknown): boolean | null {
  if (v === true || v === "yes") return true;
  if (v === false || v === "no") return false;
  return null;
}
const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};
const https = (u: unknown): string | null => (typeof u === "string" && /^https:\/\//.test(u) ? u : null);
const handle = (h: unknown) => (typeof h === "string" && /^[A-Za-z0-9_]{1,40}$/.test(h.replace(/^@/, "")) ? h.replace(/^@/, "") : null);

const EXCHANGE = /binance|coinbase|okx|okex|bybit|kraken|kucoin|gate\.?io|bitget|mexc|htx|huobi|crypto\.com|upbit|bithumb|bitfinex|bitstamp|gemini|robinhood|bitpanda|backpack exchange|exchange|hot wallet|cold wallet|deposit/i;
const POOLISH = /raydium|orca|meteora|pump\.?fun|pumpswap|jupiter|lifinity|phoenix|openbook|whirlpool|liquidity|pool|amm|vault|bonding|curve|locker|lock|escrow|vesting|treasury|program/i;
const BURN = /burn|incinerator|dead/i;
const BURN_ADDR = new Set(["1nc1nerator11111111111111111111111111111111"]);

// Top holders without liquidity pools, program vaults, burn addresses and exchange
// wallets. Pools hold their tokens in program derived addresses, which are off the
// ed25519 curve; exchanges are ordinary wallets, so they are found by CoinGecko's label.
async function realHolders(mint: string) {
  const j = await cg<any>(`/onchain/networks/solana/tokens/${mint}/top_holders?holders=40`, 1800);
  const list: any[] = j?.data?.attributes?.holders || [];
  if (!list.length) return null;
  const sum = { pools: { count: 0, pct: 0 }, exchanges: { count: 0, pct: 0 }, burned: { count: 0, pct: 0 } };
  const wallets: number[] = [];
  for (const h of list) {
    const pct = num(h?.percentage) ?? 0;
    const label = typeof h?.label === "string" ? h.label : "";
    const addr = String(h?.address || "");
    if (BURN_ADDR.has(addr) || (label && BURN.test(label))) { sum.burned.count++; sum.burned.pct += pct; }
    else if (label && EXCHANGE.test(label)) { sum.exchanges.count++; sum.exchanges.pct += pct; }
    else if (isOnCurve(addr) === false || (label && POOLISH.test(label))) { sum.pools.count++; sum.pools.pct += pct; }
    else wallets.push(pct);
  }
  const top = wallets.slice(0, 10);
  return {
    top10: top.reduce((a, x) => a + x, 0),
    walletsCounted: top.length,
    scanned: list.length,
    ...sum,
  };
}

// GET /api/tokeninfo?mint=<token mint>
// Safety and profile data from CoinGecko onchain token info.
export async function GET(req: Request) {
  const mint = (new URL(req.url).searchParams.get("mint") || "").trim();
  if (!ADDR.test(mint)) return Response.json({ error: "Invalid mint" }, { status: 400 });
  try {
    const [j, real] = await Promise.all([
      cg<any>(`/onchain/networks/solana/tokens/${mint}/info`, 1800),
      realHolders(mint).catch(() => null), // Analyst plan and up; the panel falls back without it
    ]);
    const a = j?.data?.attributes || {};
    const dist = a?.holders?.distribution_percentage || {};
    const gt = a?.gt_score_details || {};
    const desc = typeof a.description === "string" ? a.description.replace(/\s+/g, " ").trim() : "";
    const links: { label: string; url: string }[] = [];
    for (const w of (Array.isArray(a.websites) ? a.websites : []).slice(0, 2)) { const u = https(w); if (u) links.push({ label: "Website", url: u }); }
    const tw = handle(a.twitter_handle); if (tw) links.push({ label: "X", url: `https://x.com/${tw}` });
    const tg = handle(a.telegram_handle); if (tg) links.push({ label: "Telegram", url: `https://t.me/${tg}` });
    const dc = https(a.discord_url); if (dc) links.push({ label: "Discord", url: dc });
    return Response.json({
      available: true,
      gtScore: num(a.gt_score),
      gtDetails: { pool: num(gt.pool), transaction: num(gt.transaction), creation: num(gt.creation), info: num(gt.info), holders: num(gt.holders) },
      verified: a.gt_verified === true,
      mintAuthority: authority(a.mint_authority),
      freezeAuthority: authority(a.freeze_authority),
      honeypot: honeypot(a.is_honeypot),
      holders: {
        count: num(a?.holders?.count),
        top10: num(dist.top_10),
        next10: num(dist["11_20"] ?? dist["11_30"]),
        next20: num(dist["21_40"] ?? dist["31_50"]),
        rest: num(dist.rest),
        updated: typeof a?.holders?.last_updated === "string" ? a.holders.last_updated : null,
      },
      realHolders: real,
      devHoldingPct: num(a.developer_holding_percentage),
      description: desc.length > 320 ? desc.slice(0, desc.lastIndexOf(" ", 317)).replace(/[\s.,;:]+$/, "") + "..." : desc,
      links,
    }, { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400" } });
  } catch (e) {
    if (e instanceof CgError && e.status === 404) return Response.json({ available: false });
    return errorJson(e);
  }
}
