// Live Solana launches. Events come from CoinGecko's OnchainNewToken WebSocket
// channel; when that can't be reached, the newest pools are polled instead.
import { cg, unescapeText } from "@/lib/cg";

export interface LaunchEvent {
  type: "launchpad_new" | "launchpad_graduated" | "dex_new";
  mint: string; name: string | null; symbol: string | null;
  pool: string | null; fromPool: string | null; dex: string | null; t: number;
}

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const TYPES = new Set(["launchpad_new", "launchpad_graduated", "dex_new"]);
export const STREAM_URL = process.env.CG_STREAM_URL || "wss://stream.coingecko.com/v1";
const CHANNEL = JSON.stringify({ channel: "OnchainNewToken" });

// One G4 payload from the stream, or null if it isn't one
export function parseEvent(raw: any): LaunchEvent | null {
  const m = raw && typeof raw === "object" && raw.message && typeof raw.message === "object" ? raw.message : raw;
  if (!m || m.c !== "G4" || !TYPES.has(m.ty) || m.n !== "solana" || !ADDR.test(String(m.ta || ""))) return null;
  const s = (v: unknown) => (typeof v === "string" && v.trim() ? unescapeText(v.trim()).slice(0, 40) : null);
  return {
    type: m.ty, mint: m.ta, name: s(m.tn), symbol: s(m.tsy),
    pool: ADDR.test(String(m.pa || "")) ? m.pa : null, fromPool: ADDR.test(String(m.fpa || "")) ? m.fpa : null,
    dex: null, t: Number(m.t) || Math.floor(Date.now() / 1000),
  };
}

// The stream's handshake: subscribe to the channel, then filter to Solana
export function subscribeMessages() {
  return [
    JSON.stringify({ command: "subscribe", identifier: CHANNEL }),
    JSON.stringify({ command: "message", identifier: CHANNEL, data: JSON.stringify({ network_ids: ["solana"], action: "set_filter" }) }),
  ];
}

// Fallback: the newest Solana pools, as launch events
const LAUNCHPAD_DEX = new Set(["pump-fun", "raydium-launchlab", "letsbonk-fun", "meteora-dbc", "boop-fun", "stonkfun", "bags-fm", "moonshot", "moonit", "heaven", "memefun", "daos-fun"]);
export async function pollNewest(): Promise<LaunchEvent[]> {
  const j = await cg<any>(`/onchain/networks/solana/new_pools?include=base_token,dex&page=1`, 10);
  const names = new Map<string, any>();
  for (const inc of j?.included || []) if (inc?.type === "token") names.set(inc.id, inc.attributes);
  const out: LaunchEvent[] = [];
  for (const p of j?.data || []) {
    const tokId = p?.relationships?.base_token?.data?.id || "";
    const mint = String(tokId).replace(/^solana_/, "");
    if (!ADDR.test(mint)) continue;
    const a = names.get(tokId) || {};
    const dex = String(p?.relationships?.dex?.data?.id || "");
    out.push({
      type: LAUNCHPAD_DEX.has(dex) ? "launchpad_new" : "dex_new",
      mint, name: a.name ? String(a.name).slice(0, 40) : null, symbol: a.symbol ? String(a.symbol).slice(0, 40) : null,
      pool: p?.attributes?.address || null, fromPool: null, dex: dex || null,
      t: Math.floor((Date.parse(p?.attributes?.pool_created_at) || Date.now()) / 1000),
    });
  }
  return out;
}

const num = (v: unknown): number | null => { const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN; return Number.isFinite(n) ? n : null; };
const authority = (v: unknown): boolean | null => (v === null || v === undefined || v === "unknown" ? null : v === false || v === "no" || v === "" ? false : true);
const RUG_SHARE = 0.5;

// A quick look at a young token: its pool, the safety basics, and liquidity pulled out of the pool
export async function launchCheck(mint: string, pool: string | null) {
  let poolAddr = pool;
  if (!poolAddr) {
    const t = await cg<any>(`/onchain/networks/solana/tokens/${mint}/pools?page=1`, 30).catch(() => null);
    poolAddr = t?.data?.[0]?.attributes?.address || null;
  }
  const [p, info, ev] = await Promise.all([
    poolAddr ? cg<any>(`/onchain/networks/solana/pools/${poolAddr}?include=dex`, 30).catch(() => null) : null,
    cg<any>(`/onchain/networks/solana/tokens/${mint}/info`, 60).catch(() => null),
    poolAddr ? cg<any>(`/onchain/networks/solana/pools/${poolAddr}/liquidity_events?kind=remove&volume_in_usd_greater_than=100`, 30).catch(() => null) : null,
  ]);
  const pa = p?.data?.attributes || {};
  const tx = pa?.transactions?.h24 || {};
  const a = info?.data?.attributes || {};
  const liquidity = num(pa.reserve_in_usd) ?? 0;
  const events: any[] = Array.isArray(ev?.data) ? ev.data : [];
  let removed = 0, lastRemoveAt: string | null = null;
  for (const e of events) {
    const at = e?.attributes || e || {};
    const v = num(at.volume_in_usd) ?? 0;
    removed += v;
    const ts = Object.entries(at).find(([k, val]) => /timestamp|_at$/.test(k) && typeof val === "string")?.[1] as string | undefined;
    if (ts && (!lastRemoveAt || Date.parse(ts) > Date.parse(lastRemoveAt))) lastRemoveAt = ts;
  }
  const pulled = removed > 1000 && removed >= (liquidity + removed) * RUG_SHARE;
  const mintA = info ? authority(a.mint_authority) : null, freezeA = info ? authority(a.freeze_authority) : null;
  const honey = a.is_honeypot === true || a.is_honeypot === "yes" ? true : a.is_honeypot === false || a.is_honeypot === "no" ? false : null;
  const fails = [mintA === true && "mint authority active", freezeA === true && "freeze authority active", honey === true && "flagged as a honeypot", pulled && "liquidity pulled"].filter(Boolean) as string[];
  const clean = mintA === false && freezeA === false && honey !== true && !pulled;
  return {
    mint, pool: poolAddr, dex: p?.data?.relationships?.dex?.data?.id || null, indexed: !!p,
    price: num(pa.base_token_price_usd), liquidity, volume24h: num(pa?.volume_usd?.h24) ?? 0,
    buyers: Number(tx.buyers) || 0, sellers: Number(tx.sellers) || 0, change: num(pa?.price_change_percentage?.h24),
    mintAuthority: mintA, freezeAuthority: freezeA, honeypot: honey,
    removedUsd: removed, removals: events.length, lastRemoveAt, pulled,
    verdict: fails.length ? "danger" : clean ? "clean" : "pending",
    fails,
    at: new Date().toISOString(),
  };
}
