// Check before buying: one report on a token for a given trade size. Every check
// comes from data Compass already uses elsewhere; nothing is estimated except the
// price impact, which is worked out from the pool's liquidity and labelled as such.
import { cg, WSOL_MINT, isStable, toPoolRow, riskFlags } from "@/lib/cg";
import { ADDR, fromAddress, fromSymbol } from "@/lib/badge";
import { readPool } from "@/lib/read";
import { readSummary } from "@/lib/summary";
import { realTop10 } from "@/lib/holders";
import { topTraders, summarize } from "@/lib/smart";
import { coinIdForMint } from "@/lib/insights";
import { findLevels } from "@/lib/levels";

export type State = "pass" | "warn" | "fail" | "unknown";
export interface Check { key: string; label: string; state: State; value: string; note: string }

const num = (v: unknown): number | null => { const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN; return Number.isFinite(n) ? n : null; };
const authority = (v: unknown): boolean | null => (v === null || v === undefined || v === "unknown" ? null : v === false || v === "no" || v === "" ? false : true);
const usd = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)}K` : `$${n.toFixed(0)}`);
const dollars = (n: number) => `$${n.toLocaleString("en-US")}`;
const pct = (n: number) => `${n.toFixed(n < 1 ? 2 : 1)}%`;

export async function checkToken(q: string, amount: number, origin: string) {
  const found = ADDR.test(q) ? await fromAddress(q) : await fromSymbol(q);
  if (!found || !found.mint) return { found: false as const, q };
  let pool = found;
  const mint = pool.mint;
  const symbol = mint === WSOL_MINT ? "SOL" : pool.symbol;
  if (isStable(symbol, mint)) return { found: false as const, q, reason: "stablecoin" };

  const [info, holders, smart, read, candles, coinId, detail] = await Promise.all([
    cg<any>(`/onchain/networks/solana/tokens/${mint}/info`, 600).catch(() => null),
    realTop10(mint).catch(() => null),
    topTraders(mint, "realized_pnl_usd_desc").then((t) => summarize(t.traders)).catch(() => null),
    readPool(pool.address, mint).catch(() => null),
    cg<any>(`/onchain/networks/solana/pools/${pool.address}/ohlcv/hour?aggregate=1&limit=300&currency=usd&token=${mint}`, 120).catch(() => null),
    coinIdForMint(mint).catch(() => null),
    // The single pool answer carries the count of distinct wallets that traded, which pool lists may leave out
    cg<any>(`/onchain/networks/solana/pools/${pool.address}`, 60).catch(() => null),
  ]);
  const live = detail?.data ? toPoolRow(detail.data) : null;
  if (live?.uniqueTraders24 && !pool.uniqueTraders24) {
    pool = { ...pool, uniqueTraders24: live.uniqueTraders24, trades24: live.trades24 ?? pool.trades24 };
    pool.risks = riskFlags({ ...pool, fdv: pool.fdv ?? null });
  }
  const news = coinId ? await cg<any>(`/news?coin_id=${encodeURIComponent(coinId)}&per_page=3&type=news`, 900).catch(() => null) : null;

  const a = info?.data?.attributes || {};
  const mintA = info ? authority(a.mint_authority) : null, freezeA = info ? authority(a.freeze_authority) : null;
  const honey = a.is_honeypot === true || a.is_honeypot === "yes" ? true : a.is_honeypot === false || a.is_honeypot === "no" ? false : null;
  const top10 = holders && holders.wallets ? holders.top10 : null;

  // Constant-product estimate on the deepest pool: buying $A against $R of the
  // quote side pays on average A / R above the current price
  const R = pool.liquidity / 2;
  const buySlip = R > 0 ? (amount / R) * 100 : null;
  const sellSlip = R > 0 ? (amount / (R + amount)) * 100 : null;
  const hardRisks = pool.risks.filter((r) => !/liquidity/i.test(r) || /fake/i.test(r));
  // A pool holding nearly the whole supply shows the token itself as liquidity: no real depth to trade against
  const fakeLiq = pool.risks.some((r) => /fake liquidity/i.test(r));
  const known = smart ? smart.count - smart.unknown : 0;
  const inNow = smart ? smart.holding + smart.trimming : 0;
  const ov = read?.overall;
  const readOk = ov && ov.tfAvailable;

  const ageDays = pool.createdAt ? (Date.now() - Date.parse(pool.createdAt)) / 86400_000 : null;
  // Early winners selling a token that has traded for months is normal, not a warning sign
  const matureToken = ageDays !== null && ageDays > 30;
  const checks: Check[] = [
    { key: "mint", label: "Mint authority", state: mintA === false ? "pass" : mintA ? "fail" : "unknown",
      value: mintA === false ? "Revoked" : mintA ? "Active" : "Not reported", note: mintA ? "Someone can still create new tokens and dilute holders." : mintA === false ? "No new tokens can be created." : "CoinGecko has no authority data for this token." },
    { key: "freeze", label: "Freeze authority", state: freezeA === false ? "pass" : freezeA ? "fail" : "unknown",
      value: freezeA === false ? "Revoked" : freezeA ? "Active" : "Not reported", note: freezeA ? "Someone can freeze wallets so they can't sell." : freezeA === false ? "No wallet can be frozen." : "CoinGecko has no authority data for this token." },
    { key: "honeypot", label: "Can be sold", state: honey === false ? "pass" : honey ? "fail" : "unknown",
      value: honey === false ? "Yes" : honey ? "Flagged" : "Not reported", note: honey ? "Flagged as a honeypot: buyers may not be able to sell." : honey === false ? "Not flagged as a honeypot." : "No honeypot check reported." },
    { key: "holders", label: "10 largest real wallets", state: top10 === null ? "unknown" : top10 >= 50 ? "fail" : top10 >= 30 ? "warn" : "pass",
      value: top10 === null ? "Not available" : `${top10.toFixed(0)}% of supply`, note: top10 === null ? "The holder list isn't available yet." : top10 >= 30 ? "A few wallets hold a lot; one big sale moves the price." : "Supply is spread out. Pools, exchanges and burn addresses are left out." },
    { key: "liquidity", label: "Liquidity", state: fakeLiq ? "fail" : pool.liquidity >= 50_000 ? "pass" : pool.liquidity >= 10_000 ? "warn" : "fail",
      value: usd(pool.liquidity), note: fakeLiq ? "The pool holds nearly the whole supply, so most of this figure is the token itself, not cash to sell into." : pool.liquidity >= 50_000 ? "Deep enough for normal trades." : "Thin pool: prices jump on small trades and exits can be costly." },
    { key: "impact", label: `Price impact of ${dollars(amount)}`, state: fakeLiq || buySlip === null ? "unknown" : buySlip < 1 ? "pass" : buySlip < 3 ? "warn" : "fail",
      value: fakeLiq ? "Unreliable" : buySlip === null ? "Unknown" : `~${pct(buySlip)}`, note: fakeLiq ? "The liquidity figure is inflated by the token itself, so the real impact is far larger than any estimate from it." : buySlip === null ? "No liquidity figure for this pool." : `You pay about ${pct(buySlip)} above the current price. Selling ${dollars(amount)} later costs about ${pct(sellSlip!)}. Pool fees come on top. An estimate from the pool's liquidity; Jupiter may route better.` },
    { key: "trading", label: "Trading quality", state: hardRisks.length ? "fail" : "pass",
      value: `${pool.uniqueTraders24 ? `${pool.uniqueTraders24.toLocaleString("en-US")} wallets: ` : ""}${pool.buyers24.toLocaleString("en-US")} buyers / ${pool.sellers24.toLocaleString("en-US")} sellers`, note: hardRisks.length ? hardRisks.join(". ") + "." : "No fake volume or one-sided trading in the last 24 hours." },
    { key: "smart", label: "Most profitable wallets", state: !smart || known === 0 ? "unknown" : inNow / known >= 0.5 ? "pass" : inNow / known >= 0.25 || matureToken ? "warn" : "fail",
      value: !smart || known === 0 ? "Not reported" : `${inNow} of ${known} still in`, note: !smart || known === 0 ? "No profitable traders reported for this token." : inNow / known >= 0.5 ? "Most of the wallets that made money here still hold." : matureToken ? "Most of the wallets that made money here have sold, which is normal for a token trading over a month." : "Most of the wallets that made money here have sold." },
    { key: "read", label: "Compass read", state: !readOk ? "unknown" : ov!.dir === "bullish" ? "pass" : ov!.dir === "bearish" ? "fail" : "warn",
      value: !readOk ? "Too new" : `${ov!.strong ? "Strong " : ""}${ov!.dir === "bullish" ? "Buy" : ov!.dir === "bearish" ? "Sell" : "Neutral"}`, note: readOk ? readSummary(read!.timeframes, ov!) : "Not enough chart history for a read yet." },
  ];

  const fails = checks.filter((c) => c.state === "fail");
  const critical = fails.some((c) => ["mint", "freeze", "honeypot"].includes(c.key));
  const passed = checks.filter((c) => c.state === "pass").length;
  const verdict = critical ? "red-flags" : fails.length ? "concerns" : checks.some((c) => c.state !== "pass") ? "some-questions" : "clear";

  // Where the price sits on the 1h chart
  const list: any[] = candles?.data?.attributes?.ohlcv_list || [];
  const cs = list.map((k) => ({ time: Number(k[0]), open: +k[1], high: +k[2], low: +k[3], close: +k[4] })).filter((c) => c.close > 0).sort((x, y) => x.time - y.time);
  const lv = cs.length >= 60 ? findLevels(cs) : null;
  const sup = lv?.levels.filter((l) => l.kind === "support" && !l.edge).sort((x, y) => Math.abs(x.distancePct) - Math.abs(y.distancePct))[0] || null;
  const res = lv?.levels.filter((l) => l.kind === "resistance" && !l.edge).sort((x, y) => Math.abs(x.distancePct) - Math.abs(y.distancePct))[0] || null;

  const n = (Array.isArray(news) ? news : Array.isArray(news?.data) ? news.data : [])[0];

  return {
    found: true as const, q, amount,
    symbol, name: pool.name.split(" / ")[0] || symbol, mint, pool: pool.address, image: pool.image,
    price: pool.priceUsd, change24h: pool.change24h, volume24h: pool.volume24h, gtScore: num(a.gt_score),
    checks, passed, total: checks.length, verdict,
    levels: { support: sup ? { price: sup.price, pct: sup.distancePct } : null, resistance: res ? { price: res.price, pct: res.distancePct } : null },
    ageDays, listed: !!coinId,
    news: n && typeof n.title === "string" ? { title: String(n.title).slice(0, 180), url: typeof n.url === "string" && n.url.startsWith("https://") ? n.url : null, at: typeof n.posted_at === "string" ? n.posted_at : null } : null,
    links: { compass: `${origin}/token/${mint}`, jupiter: `https://jup.ag/swap/SOL-${mint}`, report: `${origin}/check?q=${mint}&usd=${amount}` },
    at: new Date().toISOString(),
  };
}
