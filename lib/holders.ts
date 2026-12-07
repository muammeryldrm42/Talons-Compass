// Real top holders: leaves out liquidity pools and program vaults (off-curve
// addresses), burn addresses and exchange wallets. Same rules as /api/tokeninfo.
import { cg } from "@/lib/cg";
import { isOnCurve } from "@/lib/solanaAddress";

const EXCHANGE = /binance|coinbase|okx|okex|bybit|kraken|kucoin|gate\.?io|bitget|mexc|htx|huobi|crypto\.com|upbit|bithumb|bitfinex|bitstamp|gemini|robinhood|bitpanda|backpack exchange|exchange|hot wallet|cold wallet|deposit/i;
const POOLISH = /raydium|orca|meteora|pump\.?fun|pumpswap|jupiter|lifinity|phoenix|openbook|whirlpool|liquidity|pool|amm|vault|bonding|curve|locker|lock|escrow|vesting|treasury|program/i;
const BURN = /burn|incinerator|dead/i;
const BURN_ADDR = new Set(["1nc1nerator11111111111111111111111111111111"]);
const num = (v: unknown) => { const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN; return Number.isFinite(n) ? n : null; };

export async function realTop10(mint: string, ttl = 600): Promise<{ top10: number; wallets: number; poolsPct: number } | null> {
  const j = await cg<any>(`/onchain/networks/solana/tokens/${mint}/top_holders?holders=40`, ttl);
  const list: any[] = j?.data?.attributes?.holders || [];
  if (!list.length) return null;
  const wallets: number[] = [];
  let poolsPct = 0;
  for (const h of list) {
    const pct = num(h?.percentage) ?? 0;
    const label = typeof h?.label === "string" ? h.label : "";
    const addr = String(h?.address || "");
    if (BURN_ADDR.has(addr) || (label && BURN.test(label))) continue;
    if (label && EXCHANGE.test(label)) continue;
    if (isOnCurve(addr) === false || (label && POOLISH.test(label))) { poolsPct += pct; continue; }
    wallets.push(pct);
  }
  const top = wallets.slice(0, 10);
  return { top10: top.reduce((a, x) => a + x, 0), wallets: top.length, poolsPct };
}
