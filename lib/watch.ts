// A snapshot of one token for the position watcher: price, liquidity, safety,
// holders, smart money and the read. The browser compares snapshots over time.
import { cg, topPoolForMint, WSOL_MINT } from "@/lib/cg";
import { readPool } from "@/lib/read";
import { realTop10 } from "@/lib/holders";
import { topTraders, summarize } from "@/lib/smart";

const authority = (v: unknown): boolean | null => (v === null || v === undefined || v === "unknown" ? null : v === false || v === "no" || v === "" ? false : true);

export async function snapshot(mint: string) {
  const pool = await topPoolForMint(mint);
  if (!pool) return { found: false as const, mint };
  const [info, holders, smart, read] = await Promise.all([
    cg<any>(`/onchain/networks/solana/tokens/${mint}/info`, 300).catch(() => null),
    realTop10(mint, 300).catch(() => null),
    mint === WSOL_MINT ? Promise.resolve(null) : topTraders(mint, "realized_pnl_usd_desc").then((t) => summarize(t.traders)).catch(() => null),
    readPool(pool.address, mint).catch(() => null),
  ]);
  const a = info?.data?.attributes || {};
  const ov = read?.overall;
  const tf4 = read?.timeframes.find((t) => t.tf === "4h");
  return {
    found: true as const, mint,
    symbol: mint === WSOL_MINT ? "SOL" : pool.symbol, image: pool.image, pool: pool.address,
    price: pool.priceUsd, liquidity: pool.liquidity,
    mintAuthority: info ? authority(a.mint_authority) : null,
    freezeAuthority: info ? authority(a.freeze_authority) : null,
    honeypot: a.is_honeypot === true || a.is_honeypot === "yes" ? true : a.is_honeypot === false || a.is_honeypot === "no" ? false : null,
    top10: holders && holders.wallets ? Math.round(holders.top10 * 10) / 10 : null,
    risks: pool.risks.filter((r) => !/liquidity/i.test(r) || /fake volume/i.test(r)),
    smartIn: smart && smart.count - smart.unknown > 0 ? smart.holding + smart.trimming : null,
    smartKnown: smart ? smart.count - smart.unknown : null,
    read: ov?.tfAvailable ? ov.dir : null,
    read4h: tf4?.ok ? tf4.dir : null,
    at: new Date().toISOString(),
  };
}
