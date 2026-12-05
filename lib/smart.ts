// Smart money: the most profitable wallets on a Solana token, and what any
// wallet holds and trades. All from CoinGecko onchain (Analyst plan and up).
import { cg } from "@/lib/cg";

export const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const TRADER_SORTS = ["realized_pnl_usd_desc", "unrealized_pnl_usd_desc", "total_buy_usd_desc", "total_sell_usd_desc", "token_balance_desc"] as const;

const num = (v: unknown): number | null => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

export type HoldStatus = "holding" | "trimming" | "exited" | "unknown";
export interface Trader {
  address: string; name: string | null; label: string | null; type: string | null;
  realized: number; unrealized: number | null; balance: number | null;
  avgBuy: number | null; avgSell: number | null;
  buys: number; sells: number; boughtUsd: number; soldUsd: number;
  boughtTokens: number | null; soldTokens: number | null;
  kept: number | null;      // share of the tokens it bought that it still holds, 0..1
  status: HoldStatus;
  explorer: string | null;
}

function status(balance: number | null, bought: number | null): { kept: number | null; status: HoldStatus } {
  if (balance === null || !bought || bought <= 0) return { kept: null, status: "unknown" };
  const kept = Math.max(0, Math.min(1, balance / bought));
  return { kept, status: kept >= 0.5 ? "holding" : kept >= 0.02 ? "trimming" : "exited" };
}

export async function topTraders(mint: string, sort: string) {
  const s = (TRADER_SORTS as readonly string[]).includes(sort) ? sort : "realized_pnl_usd_desc";
  const j = await cg<any>(`/onchain/networks/solana/tokens/${mint}/top_traders?traders=50&sort=${s}&include_address_label=true`, 600);
  const raw: any[] = j?.data?.attributes?.traders || [];
  const traders: Trader[] = raw.filter((t) => ADDR.test(String(t?.address || ""))).map((t) => {
    const bought = num(t.total_buy_token_amount);
    const bal = num(t.token_balance);
    const st = status(bal, bought);
    const ex = str(t.explorer_url);
    return {
      address: String(t.address), name: str(t.name), label: str(t.label), type: str(t.type),
      realized: num(t.realized_pnl_usd) ?? 0, unrealized: num(t.unrealized_pnl_usd), balance: bal,
      avgBuy: num(t.average_buy_price_usd), avgSell: num(t.average_sell_price_usd),
      buys: num(t.total_buy_count) ?? 0, sells: num(t.total_sell_count) ?? 0,
      boughtUsd: num(t.total_buy_usd) ?? 0, soldUsd: num(t.total_sell_usd) ?? 0,
      boughtTokens: bought, soldTokens: num(t.total_sell_token_amount),
      ...st,
      explorer: ex && /^https:\/\//.test(ex) ? ex : null,
    };
  });
  return { traders, sort: s };
}

// What the 20 most profitable wallets are doing now
export function summarize(byRealized: Trader[]) {
  const top = byRealized.filter((t) => t.realized > 0).slice(0, 20);
  const c = { holding: 0, trimming: 0, exited: 0, unknown: 0 };
  for (const t of top) c[t.status]++;
  const known = top.length - c.unknown;
  return {
    count: top.length,
    ...c,
    realized: top.reduce((a, t) => a + t.realized, 0),
    unrealized: top.reduce((a, t) => a + (t.unrealized ?? 0), 0),
    stillInShare: known ? (c.holding + c.trimming) / known : null,
  };
}

export async function walletView(address: string) {
  const [pnl, bal, trades] = await Promise.all([
    cg<any>(`/onchain/wallets/${address}/pnl?networks=solana&sort=realized_pnl_usd_desc&per_page=50`, 600).catch((e) => ({ error: String(e?.message || e) })),
    cg<any>(`/onchain/wallets/${address}/balances?networks=solana&value_usd_min=1&per_page=30`, 300).catch((e) => ({ error: String(e?.message || e) })),
    cg<any>(`/onchain/networks/solana/wallets/${address}/trades?per_page=40`, 300).catch((e) => ({ error: String(e?.message || e) })),
  ]);
  if ((pnl as any).error && (bal as any).error && (trades as any).error) throw new Error((pnl as any).error);

  const pa = (pnl as any)?.data?.attributes;
  const tokens = ((pa?.token_stats || []) as any[]).filter((t) => t?.network === "solana" || !t?.network).map((t) => ({
    address: String(t.address || ""), symbol: str(t.symbol) || "?", name: str(t.name),
    realized: num(t.realized_pnl_usd) ?? 0, unrealized: num(t.unrealized_pnl_usd),
    boughtUsd: num(t.total_buy_usd) ?? 0, soldUsd: num(t.total_sell_usd) ?? 0,
    buys: num(t.total_buy_count) ?? 0, sells: num(t.total_sell_count) ?? 0,
  }));

  const ba = (bal as any)?.data?.attributes;
  const holdings = ((ba?.balances || []) as any[]).map((b) => {
    const dec = num(b.decimals) ?? 0;
    const amt = num(b.balance) ?? (num(b.balance_raw) !== null ? Number(b.balance_raw) / 10 ** dec : null);
    return {
      address: String(b.address || ""), symbol: str(b.symbol) || "?", name: str(b.name), native: b.token_type === "native",
      amount: amt, price: num(b.price_usd), value: num(b.value_usd), change24h: num(b.h24_price_change_percentage),
      reserve: num(b.total_reserve_in_usd),
    };
  }).filter((h) => (h.value ?? 0) >= 1);

  // Trade list: name tokens from what the wallet holds or has traded
  const names = new Map<string, string>();
  for (const t of tokens) if (t.address) names.set(t.address, t.symbol);
  for (const h of holdings) if (h.address) names.set(h.address, h.symbol);
  const recent = (((trades as any)?.data || []) as any[]).map((x) => {
    const a = x?.attributes || {};
    const kind = a.kind === "sell" ? "sell" : "buy";
    const token = kind === "buy" ? String(a.to_token_address || "") : String(a.from_token_address || "");
    return {
      time: str(a.block_timestamp), kind, token, symbol: names.get(token) || null,
      usd: num(a.volume_in_usd), tx: str(a.tx_hash), dex: str(a.pool_dex),
    };
  });

  return {
    address,
    totals: {
      realized: num(pa?.total_realized_pnl_usd), unrealized: num(pa?.total_unrealized_pnl_usd), tokens: num(pa?.total_tokens),
      value: num(ba?.total_value_usd), holdings: num(ba?.total_holdings),
    },
    tokens: tokens.slice(0, 15),
    holdings: holdings.slice(0, 20),
    trades: recent.slice(0, 30),
    partial: { pnl: !!(pnl as any).error, balances: !!(bal as any).error, trades: !!(trades as any).error },
  };
}
