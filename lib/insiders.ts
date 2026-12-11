// Insider wallets: where a Solana token's non-circulating supply sits (from
// CoinGecko's supply breakdown) and what those wallets did with it in the last
// 30 days (from onchain transfers by wallet).
import { cg, isStable } from "@/lib/cg";
import { coinIndex, coinIdForMint } from "@/lib/insights";
import { isWrapper } from "@/lib/universe";

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const EXCHANGE = /binance|coinbase|okx|okex|bybit|kraken|kucoin|gate\.?io|bitget|mexc|htx|huobi|crypto\.com|upbit|bithumb|bitfinex|bitstamp|gemini|robinhood|bitpanda|backpack|exchange|hot wallet|deposit/i;
const WALLETS = 6;      // the largest insider wallets checked per token
const DAYS = 30;
export const ALERT_PCT = 1;  // share of total supply leaving the insider wallets in 30 days
const num = (v: unknown): number | null => { const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN; return Number.isFinite(n) ? n : null; };

export interface Move { at: string; from: string; to: string; amount: number; pctSupply: number; usd: number | null; to_kind: "insider" | "exchange" | "other"; toLabel: string | null; tx: string }
export interface InsiderWallet { address: string; label: string; balance: number; pctSupply: number; out30: number; in30: number; lastMove: string | null }

// Coins without a breakdown are remembered for 6 hours, so they aren't asked again on every visit
const missing = new Map<string, number>();
const MISSING_MS = 6 * 3600_000;

async function breakdown(id: string) {
  const miss = missing.get(id);
  if (miss && Date.now() - miss < MISSING_MS) return null;
  const j = await cg<any>(`/coins/${encodeURIComponent(id)}/supply_breakdown`, 3600).catch((e) => { if ((e as any)?.status === 404) missing.set(id, Date.now()); return null; });
  const sd = j?.supply_data || {};
  const total = num(sd.total_supply);
  const wallets = ((j?.non_circulating_wallets || []) as any[])
    .filter((w) => ADDR.test(String(w?.address || "")))
    .map((w) => ({ address: String(w.address), label: String(w.label || "Unlabelled").slice(0, 60), balance: num(w.balance) ?? 0, pctSupply: num(w.percentage_of_total_supply) ?? 0, anomaly: w.anomaly === true }))
    .sort((a, b) => b.balance - a.balance);
  if (!j || !total || !wallets.length) { if (j) missing.set(id, Date.now()); return null; }
  return { total, circulating: num(sd.circulating_supply), nonCirculating: num(sd.non_circulating_supply), wallets, updated: typeof sd.last_updated === "string" ? sd.last_updated : null };
}

// Solana-native coins that have insider wallets on Solana, largest first
export async function insiderList() {
  const [{ byId }, markets] = await Promise.all([
    coinIndex(),
    cg<any[]>(`/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=80&page=1`, 3600).then((l) => (Array.isArray(l) ? l.slice(0, 80) : [])),
  ]);
  const coins = (markets || []).filter((c) => { const m = byId.get(c.id); return m?.mint && m.solanaOnly && !isStable(String(c.symbol || ""), m.mint) && !isWrapper(String(c.symbol || "")); });
  const found = await Promise.all(coins.map(async (c) => {
    const b = await breakdown(c.id);
    if (!b) return null;
    const insiderPct = b.wallets.reduce((a, w) => a + w.pctSupply, 0);
    return { id: String(c.id), symbol: String(c.symbol || "").toUpperCase(), name: String(c.name || ""), image: typeof c.image === "string" ? c.image : null, mint: byId.get(c.id)!.mint!, marketCap: num(c.market_cap), price: num(c.current_price), wallets: b.wallets.length, insiderPct };
  }));
  const tokens = found.filter((x): x is NonNullable<typeof x> => !!x);
  return { tokens, checked: coins.length, at: new Date().toISOString() };
}

// One token: its insider wallets and their moves over 30 days
export async function insiderToken(opts: { id?: string; mint?: string }) {
  const id = opts.id || (opts.mint ? await coinIdForMint(opts.mint) : null);
  if (!id) return { found: false as const, reason: "not-listed" };
  const { byId } = await coinIndex();
  const mint = opts.mint || byId.get(id)?.mint;
  if (!mint) return { found: false as const, reason: "not-solana" };
  const [b, mk, holders] = await Promise.all([
    breakdown(id),
    cg<any[]>(`/coins/markets?vs_currency=usd&ids=${encodeURIComponent(id)}`, 300).catch(() => []),
    cg<any>(`/onchain/networks/solana/tokens/${mint}/top_holders?holders=40`, 3600).catch(() => null),
  ]);
  if (!b) return { found: false as const, reason: "no-breakdown" };
  const price = num(mk?.[0]?.current_price);
  const exchanges = new Map<string, string>();
  for (const h of holders?.data?.attributes?.holders || []) if (typeof h?.label === "string" && EXCHANGE.test(h.label)) exchanges.set(String(h.address), h.label);
  const insiderSet = new Set(b.wallets.map((w) => w.address));

  const to = Math.floor(Date.now() / 1000), from = to - DAYS * 86400;
  const checked = b.wallets.slice(0, WALLETS);
  const results = await Promise.all(checked.map(async (w) => {
    const j = await cg<any>(`/onchain/networks/solana/wallets/${w.address}/transfers?token=${mint}&from=${from}&to=${to}&per_page=300`, 1800).catch(() => null);
    const rows: any[] = j?.data || [];
    let out30 = 0, in30 = 0, last: string | null = null;
    const moves: Move[] = [];
    for (const r of rows) {
      const a = r?.attributes || {};
      const dec = num(a.decimals) ?? 0;
      const amount = num(a.amount) ?? ((num(a.amount_raw) ?? 0) / Math.pow(10, dec));
      const at = typeof a.block_timestamp === "string" ? a.block_timestamp : null;
      if (at && (!last || Date.parse(at) > Date.parse(last))) last = at;
      const dir = a.direction === "in" || a.to_address === w.address ? "in" : "out";
      if (dir === "in") { in30 += amount; continue; }
      out30 += amount;
      const dest = String(a.to_address || "");
      const kind: Move["to_kind"] = insiderSet.has(dest) ? "insider" : exchanges.has(dest) ? "exchange" : "other";
      moves.push({ at: at || "", from: w.address, to: dest, amount, pctSupply: (amount / b.total) * 100, usd: price !== null ? amount * price : null, to_kind: kind, toLabel: kind === "exchange" ? exchanges.get(dest)! : kind === "insider" ? (b.wallets.find((x) => x.address === dest)?.label || "insider wallet") : null, tx: String(a.tx_hash || "") });
    }
    return { wallet: { address: w.address, label: w.label, balance: w.balance, pctSupply: w.pctSupply, out30, in30, lastMove: last } as InsiderWallet, moves, ok: !!j };
  }));

  const moves = results.flatMap((r) => r.moves).sort((x, y) => Date.parse(y.at) - Date.parse(x.at));
  const leaving = moves.filter((m) => m.to_kind !== "insider");
  const leftPct = leaving.reduce((a, m) => a + m.pctSupply, 0);
  const toExchangePct = leaving.filter((m) => m.to_kind === "exchange").reduce((a, m) => a + m.pctSupply, 0);
  const internal = moves.length - leaving.length;
  const lastAny = results.map((r) => r.wallet.lastMove).filter(Boolean).sort().pop() || null;
  const status = leftPct >= ALERT_PCT || toExchangePct > 0 ? "alert" : leaving.length || internal ? "watch" : "quiet";

  return {
    found: true as const, id, mint, price,
    supply: { total: b.total, circulating: b.circulating, nonCirculating: b.nonCirculating, insiderPct: b.wallets.reduce((a, w) => a + w.pctSupply, 0), updated: b.updated },
    wallets: results.map((r) => r.wallet), walletsTotal: b.wallets.length, checkedWallets: checked.length, failedWallets: results.filter((r) => !r.ok).length,
    moves: moves.slice(0, 25), leftPct, leftUsd: price !== null ? leaving.reduce((a, m) => a + m.amount, 0) * price : null, toExchangePct, internalMoves: internal,
    lastMove: lastAny, quietDays: lastAny ? Math.floor((Date.now() - Date.parse(lastAny)) / 86400_000) : null,
    status, days: DAYS, at: new Date().toISOString(),
  };
}
