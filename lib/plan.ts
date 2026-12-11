// Position planner: take-profit and stop levels from the chart's own support and
// resistance, a position size from the risk the trader accepts, and a check that
// the pool can absorb the exit.
import { cg, WSOL_MINT, isStable } from "@/lib/cg";
import { ADDR, fromAddress, fromSymbol } from "@/lib/badge";
import { readPool } from "@/lib/read";
import { findLevels, Level } from "@/lib/levels";

export const DEFAULT_STOP_PCT = 15;  // when no support sits within reach
const MIN_GAP_PCT = 1.5;             // a level closer than this to the entry is too close to plan around
const MAX_STOP_PCT = 25;
const BUFFER = 0.005;                // stop just under support, so a wick to the level doesn't trigger it

type Src = { price: number; touches: number; tf: string; edge?: boolean };

async function candles(pool: string, mint: string, tf: "hour" | "hour4") {
  const path = tf === "hour" ? "hour?aggregate=1" : "hour?aggregate=4";
  const j = await cg<any>(`/onchain/networks/solana/pools/${pool}/ohlcv/${path}&limit=300&currency=usd&token=${mint}`, tf === "hour" ? 120 : 300).catch(() => null);
  const list: any[] = j?.data?.attributes?.ohlcv_list || [];
  return list.map((k) => ({ time: Number(k[0]), open: +k[1], high: +k[2], low: +k[3], close: +k[4] })).filter((c) => c.close > 0).sort((a, b) => a.time - b.time);
}

export async function planTrade(q: string, opts: { entry: number | null; bank: number; riskPct: number }, origin: string) {
  const pool = ADDR.test(q) ? await fromAddress(q) : await fromSymbol(q);
  if (!pool || !pool.mint) return { found: false as const, q };
  const mint = pool.mint;
  const symbol = mint === WSOL_MINT ? "SOL" : pool.symbol;
  if (isStable(symbol, mint)) return { found: false as const, q, reason: "stablecoin" };

  const [c1, c4, read] = await Promise.all([candles(pool.address, mint, "hour"), candles(pool.address, mint, "hour4"), readPool(pool.address, mint).catch(() => null)]);
  const price = pool.priceUsd;
  const entry = opts.entry && opts.entry > 0 ? opts.entry : price;

  // Every repeated level from both charts, measured from the entry
  const levels: Src[] = [];
  const add = (lv: ReturnType<typeof findLevels>, tf: string) => lv?.levels.forEach((l: Level) => { if (!l.edge) levels.push({ price: l.price, touches: l.touches, tf }); });
  if (c1.length >= 60) add(findLevels(c1, 6), "1h");
  if (c4.length >= 60) add(findLevels(c4, 6), "4h");
  const dist = (p: number) => ((p - entry) / entry) * 100;
  const above = levels.filter((l) => dist(l.price) >= MIN_GAP_PCT).sort((a, b) => a.price - b.price);
  const below = levels.filter((l) => -dist(l.price) >= MIN_GAP_PCT && -dist(l.price) <= MAX_STOP_PCT).sort((a, b) => b.price - a.price);

  // Stop: just under the nearest support, or a fixed distance when there is none
  const sup = below[0] || null;
  const stop = sup ? sup.price * (1 - BUFFER) : entry * (1 - DEFAULT_STOP_PCT / 100);
  const stopPct = dist(stop);
  const riskPerUnit = entry - stop;

  // Targets: the next two resistances that sit at least 1% apart, or 2R and 3R when the chart shows none
  const t1 = above[0] || null;
  const t2 = t1 ? above.find((l) => l.price > t1.price * 1.01) || null : null;
  const tp1 = t1 ? t1.price : entry + 2 * riskPerUnit;
  const tp2 = t2 ? t2.price : t1 ? tp1 + riskPerUnit : entry + 3 * riskPerUnit;
  const reward = (tp1 - entry) * 0.5 + (tp2 - entry) * 0.5;
  const rr = riskPerUnit > 0 ? reward / riskPerUnit : null;

  // Size so that hitting the stop loses exactly the risk the trader accepts
  const riskUsd = opts.bank * (opts.riskPct / 100);
  const lossFrac = riskPerUnit / entry;
  const rawSize = lossFrac > 0 ? riskUsd / lossFrac : 0;
  const size = Math.min(rawSize, opts.bank);
  const capped = rawSize > opts.bank;

  // Exit liquidity: constant-product slippage of selling the whole position at once
  const R = pool.liquidity / 2;
  const exitSlip = R > 0 ? (size / (R + size)) * 100 : null;
  const entrySlip = R > 0 ? (size / R) * 100 : null;

  const ov = read?.overall;
  const tf4 = read?.timeframes.find((t) => t.tf === "4h");
  const warnings: string[] = [];
  if (ov?.tfAvailable && ov.dir === "bearish") warnings.push(`Compass reads ${ov.strong ? "Strong sell" : "Sell"} overall: this plan buys against the trend.`);
  else if (tf4?.ok && tf4.dir === "bearish") warnings.push("The 4 hour chart reads Sell: the bigger trend points down.");
  if (!sup) warnings.push(`No support repeats within ${MAX_STOP_PCT}% below the entry, so the stop sits a fixed ${DEFAULT_STOP_PCT}% below it.`);
  if (!t1) warnings.push("No resistance repeats above the entry, so the targets are set at 2 and 3 times the risk.");
  else if (!t2) warnings.push("Only one resistance repeats above the entry; the second target is one more step of risk above it.");
  if (capped) warnings.push(`At this stop distance your risk rule would need more than your whole bankroll, so the size is capped at ${opts.bank.toLocaleString("en-US")} dollars and the real loss at the stop is smaller.`);
  if (exitSlip !== null && exitSlip >= 2) warnings.push(`Selling the whole position at once would move the price about ${exitSlip.toFixed(1)}%: sell in parts.`);
  if (price <= stop) warnings.unshift(`The price (${price.toPrecision(4)}) is already at or below this stop: the plan's exit has been reached.`);
  else if (price >= tp1) warnings.unshift(`The price (${price.toPrecision(4)}) is already above the first target.`);
  if (pool.risks.length) warnings.push(`Pool flags: ${pool.risks.join(", ")}.`);

  const lossAtStop = size * lossFrac;
  const gainAt = (tp: number) => size * ((tp - entry) / entry);
  return {
    found: true as const, q,
    symbol, name: pool.name.split(" / ")[0] || symbol, mint, pool: pool.address, image: pool.image,
    price, entry, entryIsPrice: !(opts.entry && opts.entry > 0), bank: opts.bank, riskPct: opts.riskPct, liquidity: pool.liquidity,
    plan: {
      tp1: { price: tp1, pct: dist(tp1), share: 50, gain: gainAt(tp1) * 0.5, why: t1 ? `${t1.tf} resistance, ${t1.touches} touches` : "2 times the risk, no resistance on the chart" },
      tp2: { price: tp2, pct: dist(tp2), share: 50, gain: gainAt(tp2) * 0.5, why: t2 ? `${t2.tf} resistance, ${t2.touches} touches` : t1 ? "one more step of risk above the first target" : "3 times the risk, no resistance on the chart" },
      stop: { price: stop, pct: stopPct, loss: lossAtStop, why: sup ? `just under ${sup.tf} support (${sup.touches} touches)` : `fixed ${DEFAULT_STOP_PCT}% below the entry` },
      size, units: entry > 0 ? size / entry : 0, rr, riskUsd, capped,
    },
    slippage: { entry: entrySlip, exit: exitSlip },
    read: ov?.tfAvailable ? { dir: ov.dir, strong: ov.strong, tf4: tf4?.ok ? tf4.dir : null } : null,
    warnings,
    links: { jupiter: `https://jup.ag/swap/SOL-${mint}`, compass: `${origin}/token/${mint}`, check: `${origin}/check?q=${mint}&usd=${Math.round(size)}` },
    at: new Date().toISOString(),
  };
}
