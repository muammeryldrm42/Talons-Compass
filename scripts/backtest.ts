// Generates data/backtest.json, the backtest shown on the Docs page.
//
//   npm run backtest                                  about six months, 1h and 4h
//   npm run backtest -- --years=2 --parallel=4        two years, 4h and 1d, four processes
//   npm run backtest -- --tf=1h,4h,1d                 pick timeframes
//   npm run backtest -- --cost=0.5                    deduct 0.5% per round trip (default 0, results before costs)
//   npm run backtest -- --tokens=SOL,JUP --out=p.json a subset, saved as a raw part
//   npm run backtest -- --merge=a.json,b.json         merge raw parts into data/backtest.json
//
// More than 180 days of history needs a CoinGecko Analyst plan key or above.
//
// Data: CoinGecko onchain OHLCV. With COINGECKO_API_KEY set it uses the
// CoinGecko Pro API; without a key it uses the public GeckoTerminal API
// (CoinGecko's onchain dataset, about 30 calls a minute).
// There is no synthetic fallback: a token without enough real candles is skipped and listed.
import { writeFileSync, readFileSync, mkdirSync, existsSync, unlinkSync } from "fs";
import { spawn } from "child_process";
import { tmpdir } from "os";
import { join } from "path";
import { STRATEGIES, CATEGORY_LABELS } from "../lib/registry";
import { Candle } from "../lib/indicators";
import {
  backtestSeries, setCosts, TradeStats, ReadResult, PosResult, emptyTrade, emptyRead, mergeTrade, mergeRead, VARIANTS, Variant,
  WARMUP, MAX_HOLD, HORIZON, ROUND_TRIP_COST, SWITCH_COST, MIN_HOLD, IS_SHARE,
} from "../lib/backtest";

// Solana tokens by mint. A token whose onchain symbol does not match is skipped.
export const BASKET: { symbol: string; mint: string; group: "major" | "defi" | "meme" | "infra" }[] = [
  { symbol: "SOL", mint: "So11111111111111111111111111111111111111112", group: "major" },
  { symbol: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", group: "defi" },
  { symbol: "RAY", mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", group: "defi" },
  { symbol: "JTO", mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", group: "defi" },
  { symbol: "KMNO", mint: "KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS", group: "defi" },
  { symbol: "PYTH", mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", group: "infra" },
  { symbol: "W", mint: "85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ", group: "infra" },
  { symbol: "RENDER", mint: "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof", group: "infra" },
  { symbol: "HNT", mint: "hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux", group: "infra" },
  { symbol: "BONK", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", group: "meme" },
  { symbol: "WIF", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", group: "meme" },
  { symbol: "POPCAT", mint: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", group: "meme" },
  { symbol: "TRUMP", mint: "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN", group: "meme" },
  { symbol: "Fartcoin", mint: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump", group: "meme" },
  { symbol: "PENGU", mint: "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv", group: "meme" },
  { symbol: "MEW", mint: "MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5", group: "meme" },
  { symbol: "BOME", mint: "ukHH6c7mMyiWCf1b9pnWe25TSpkDDt3H5pQZgZ74J82", group: "meme" },
  { symbol: "MOODENG", mint: "ED5nyyWEzpPPiWimP8vYm7sD7TD3LAt3Q3gRTWHzPJBY", group: "meme" },
  { symbol: "PNUT", mint: "2qEHjDLDLbuBgRYvsxhc5D6uDWAivNFZGan56P1tpump", group: "meme" },
];

const ALL_TIMEFRAMES = [
  { tf: "1h", path: "hour", agg: 1, barsPerYear: 24 * 365 },
  { tf: "4h", path: "hour", agg: 4, barsPerYear: 6 * 365 },
  { tf: "1d", path: "day", agg: 1, barsPerYear: 365 },
];
const ARGS: Record<string, string> = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? "1"]; }));
const YEARS = ARGS.years ? Math.max(0.25, Number(ARGS.years)) : null;
setCosts(ARGS.cost ? Math.max(0, Number(ARGS.cost)) / 100 : 0);
// Default window: about six months (the public API limit). With --years, the window is that many years.
const DEFAULT_TARGET: Record<string, number> = { "1h": 3000, "4h": 2000, "1d": 1000 };
const TF_LIST = (ARGS.tf ? ARGS.tf.split(",") : YEARS && YEARS > 0.75 ? ["4h", "1d"] : ["1h", "4h"]).filter((t) => ALL_TIMEFRAMES.some((x) => x.tf === t));
const TIMEFRAMES = ALL_TIMEFRAMES.filter((t) => TF_LIST.includes(t.tf)).map((t) => ({
  ...t,
  target: YEARS ? Math.ceil(YEARS * t.barsPerYear) + WARMUP : DEFAULT_TARGET[t.tf],
}));
const MIN_CANDLES = WARMUP + HORIZON + 60;

const KEY = process.env.COINGECKO_API_KEY;
const BASE = KEY ? "https://pro-api.coingecko.com/api/v3/onchain" : "https://api.geckoterminal.com/api/v2";
const SOURCE = KEY ? "CoinGecko Pro API (onchain)" : "GeckoTerminal public API (CoinGecko onchain data)";
const PAUSE = KEY ? 250 : 2300;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(path: string): Promise<any> {
  for (let attempt = 0; attempt < 5; attempt++) {
    await sleep(PAUSE);
    const r = await fetch(`${BASE}${path}`, { headers: KEY ? { "x-cg-pro-api-key": KEY, accept: "application/json" } : { accept: "application/json" } });
    if (r.status === 429) { await sleep(20000); continue; }
    if (!r.ok) throw new Error(`${r.status} on ${path.split("?")[0]}`);
    return r.json();
  }
  throw new Error(`rate limited on ${path.split("?")[0]}`);
}

async function topPool(mint: string) {
  const j = await get(`/networks/solana/tokens/${mint}/pools?page=1&include=base_token`);
  const pools = (j?.data || []).filter((p: any) => p?.relationships?.base_token?.data?.id === `solana_${mint}`);
  pools.sort((a: any, b: any) => Number(b.attributes.reserve_in_usd) - Number(a.attributes.reserve_in_usd));
  const p = pools[0];
  if (!p) return null;
  const tok = (j.included || []).find((x: any) => x.id === `solana_${mint}`);
  return { pool: p.attributes.address as string, symbol: (tok?.attributes?.symbol || "") as string, liquidity: Number(p.attributes.reserve_in_usd) || 0 };
}

// Pages back through history with before_timestamp until `target` candles or no more data
async function candles(pool: string, mint: string, path: string, agg: number, target: number): Promise<Candle[]> {
  const byTime = new Map<number, Candle>();
  let before: number | null = null;
  while (byTime.size < target) {
    const q = `/networks/solana/pools/${pool}/ohlcv/${path}?aggregate=${agg}&limit=1000&currency=usd&token=${mint}${before ? `&before_timestamp=${before}` : ""}`;
    let list: any[] = [];
    try {
      list = (await get(q))?.data?.attributes?.ohlcv_list || [];
    } catch (e) {
      // Older pages can be refused (the public API keeps about six months). Keep what we have.
      if (byTime.size) break;
      throw e;
    }
    let oldest = Infinity, added = 0;
    for (const k of list) {
      const c = { time: Number(k[0]), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +(k[5] || 0) };
      if (!(c.time > 0 && c.close > 0 && c.high >= c.low)) continue;
      if (!byTime.has(c.time)) { byTime.set(c.time, c); added++; }
      oldest = Math.min(oldest, c.time);
    }
    if (!added || !isFinite(oldest) || list.length < 1000) break;
    before = oldest;
  }
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time).slice(-target);
}

type ByTf<T> = Record<string, Record<string, T>>; // tf -> strategy id -> T
interface VariantPart {
  trades: ByTf<{ is: TradeStats; oos: TradeStats }>;
  tradeSeries: ByTf<number[]>; // net sum per series that had trades
  r1Trades: ByTf<{ is: TradeStats; oos: TradeStats }>;   // same, with the 1R target
  r1Series: ByTf<number[]>;
  pos: ByTf<PosResult[]>;      // one per series
}
interface Part {
  source?: string;
  tokens: { symbol: string; mint: string; pool: string; group: string; liquidity: number; series: { tf: string; candles: number; from: number; to: number; bars: number; hold: number }[] }[];
  skipped: { symbol: string; reason: string }[];
  v: Record<Variant, VariantPart>;
  read: Record<string, ReadResult>;
}

const newVariantPart = (): VariantPart => ({ trades: {}, tradeSeries: {}, r1Trades: {}, r1Series: {}, pos: {} });
const newPart = (): Part => ({ tokens: [], skipped: [], v: { raw: newVariantPart(), trend: newVariantPart() }, read: {} });

async function runPart(symbols: string[] | null): Promise<Part> {
  const part = newPart();
  for (const tf of TIMEFRAMES) {
    part.read[tf.tf] = emptyRead();
    for (const v of VARIANTS) { const vp = part.v[v]; vp.trades[tf.tf] = {}; vp.tradeSeries[tf.tf] = {}; vp.r1Trades[tf.tf] = {}; vp.r1Series[tf.tf] = {}; vp.pos[tf.tf] = {}; }
  }
  const norm = (x: string) => x.replace(/^\$/, "").toLowerCase();
  for (const t of BASKET.filter((b) => !symbols || symbols.includes(b.symbol))) {
    try {
      const p = await topPool(t.mint);
      if (!p) { part.skipped.push({ symbol: t.symbol, reason: "no Solana pool" }); continue; }
      if (p.symbol && norm(p.symbol) !== norm(t.symbol)) { part.skipped.push({ symbol: t.symbol, reason: `mint resolves to ${p.symbol}` }); continue; }
      const entry: Part["tokens"][number] = { symbol: t.symbol, mint: t.mint, pool: p.pool, group: t.group, liquidity: Math.round(p.liquidity), series: [] };
      for (const tf of TIMEFRAMES) {
        let c: Candle[];
        try { c = await candles(p.pool, t.mint, tf.path, tf.agg, tf.target); }
        catch (e: any) { part.skipped.push({ symbol: `${t.symbol} ${tf.tf}`, reason: e?.message || "fetch failed" }); continue; }
        if (c.length < MIN_CANDLES) { part.skipped.push({ symbol: `${t.symbol} ${tf.tf}`, reason: `only ${c.length} candles` }); continue; }
        const t0 = Date.now();
        const r = backtestSeries(c, tf.barsPerYear);
        console.log(`${t.symbol} ${tf.tf}: ${c.length} candles, ${r.evaluatedBars} bars, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        for (const [id, byVar] of Object.entries(r.perStrategy)) {
          for (const v of VARIANTS) {
            const st = byVar[v], vp = part.v[v];
            const prev = vp.trades[tf.tf][id] || { is: emptyTrade(), oos: emptyTrade() };
            vp.trades[tf.tf][id] = { is: mergeTrade(prev.is, st.is), oos: mergeTrade(prev.oos, st.oos) };
            if (st.is.trades + st.oos.trades > 0) (vp.tradeSeries[tf.tf][id] ||= []).push(st.is.sumRet + st.oos.sumRet);
            const pr1 = vp.r1Trades[tf.tf][id] || { is: emptyTrade(), oos: emptyTrade() };
            vp.r1Trades[tf.tf][id] = { is: mergeTrade(pr1.is, st.r1.is), oos: mergeTrade(pr1.oos, st.r1.oos) };
            if (st.r1.is.trades + st.r1.oos.trades > 0) (vp.r1Series[tf.tf][id] ||= []).push(st.r1.is.sumRet + st.r1.oos.sumRet);
            (vp.pos[tf.tf][id] ||= []).push(st.pos);
          }
        }
        part.read[tf.tf] = mergeRead(part.read[tf.tf], r.read);
        entry.series.push({ tf: tf.tf, candles: c.length, from: c[0].time, to: c[c.length - 1].time, bars: r.evaluatedBars, hold: r.hold });
      }
      if (entry.series.length) part.tokens.push(entry);
    } catch (e: any) {
      part.skipped.push({ symbol: t.symbol, reason: e?.message || "error" });
    }
  }
  return part;
}

function mergeParts(parts: Part[]): Part {
  const out = newPart();
  out.source = parts[0]?.source;
  for (const p of parts) {
    out.tokens.push(...p.tokens); out.skipped.push(...p.skipped);
    for (const v of VARIANTS) {
      const src = p.v[v], dst = out.v[v];
      for (const [tf, byId] of Object.entries(src.trades)) {
        dst.trades[tf] ||= {};
        for (const [id, st] of Object.entries(byId)) {
          const prev = dst.trades[tf][id] || { is: emptyTrade(), oos: emptyTrade() };
          dst.trades[tf][id] = { is: mergeTrade(prev.is, st.is), oos: mergeTrade(prev.oos, st.oos) };
        }
      }
      for (const [tf, byId] of Object.entries(src.tradeSeries)) { dst.tradeSeries[tf] ||= {}; for (const [id, arr] of Object.entries(byId)) (dst.tradeSeries[tf][id] ||= []).push(...arr); }
      for (const [tf, byId] of Object.entries(src.r1Trades || {})) {
        dst.r1Trades[tf] ||= {};
        for (const [id, st] of Object.entries(byId)) {
          const prev = dst.r1Trades[tf][id] || { is: emptyTrade(), oos: emptyTrade() };
          dst.r1Trades[tf][id] = { is: mergeTrade(prev.is, st.is), oos: mergeTrade(prev.oos, st.oos) };
        }
      }
      for (const [tf, byId] of Object.entries(src.r1Series || {})) { dst.r1Series[tf] ||= {}; for (const [id, arr] of Object.entries(byId)) (dst.r1Series[tf][id] ||= []).push(...arr); }
      for (const [tf, byId] of Object.entries(src.pos)) { dst.pos[tf] ||= {}; for (const [id, arr] of Object.entries(byId)) (dst.pos[tf][id] ||= []).push(...arr); }
    }
    for (const [tf, r] of Object.entries(p.read)) out.read[tf] = mergeRead(out.read[tf] || emptyRead(), r);
  }
  return out;
}

// ---------- summaries ----------
const r2 = (x: number) => Math.round(x * 100) / 100;
const pct = (x: number) => r2(x * 100);
const median = (a: number[]) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

function tradeSummary(st: TradeStats) {
  const n = st.trades;
  const avg = n ? st.sumRet / n : 0;
  const sd = n > 1 ? Math.sqrt(Math.max(0, (st.sumSq - n * avg * avg) / (n - 1))) : 0;
  return {
    trades: n,
    winRate: n ? pct(st.wins / n) : null,
    avgReturn: n ? pct(avg) : null,
    totalReturn: pct(st.sumRet),
    profitFactor: st.grossLoss > 0 ? r2(st.grossWin / st.grossLoss) : st.grossWin > 0 ? null : 0,
    tStat: n > 1 && sd > 0 ? r2(avg / (sd / Math.sqrt(n))) : null,
    avgBarsHeld: n ? Math.round((st.bars / n) * 10) / 10 : null,
    exits: { tp: st.tp, sl: st.sl, timeout: st.timeout },
  };
}

// A series counts as "in the market" when the strategy held the token at least 5% of the time.
// Strategies that almost never buy would otherwise look good in a falling market just by holding cash.
function posSummary(list: PosResult[]) {
  if (!list.length) return null;
  const active = list.filter((p) => p.exposure >= 0.05);
  return {
    series: list.length,
    inMarket: active.length,
    beatHoldInMarket: active.filter((p) => p.ret > p.hold).length,
    medianReturn: pct(median(list.map((p) => p.ret))),
    medianHold: pct(median(list.map((p) => p.hold))),
    beatHold: list.filter((p) => p.ret > p.hold).length,
    profitable: list.filter((p) => p.ret > 0).length,
    sharpe: r2(mean(list.map((p) => p.sharpe))),
    maxDrawdown: pct(mean(list.map((p) => p.maxDD))),
    exposure: pct(mean(list.map((p) => p.exposure))),
  };
}

export const ROBUST = { minTrades: 50, minOosTrades: 15, minT: 2, minTokenShare: 0.6 };

function summarizeVariant(vp: VariantPart, id: string, tfs: string[], exit: "own" | "r1" = "own") {
  const tradesSrc = exit === "own" ? vp.trades : vp.r1Trades;
  const seriesSrc = exit === "own" ? vp.tradeSeries : vp.r1Series;
  let is = emptyTrade(), oos = emptyTrade();
  const byTf: Record<string, any> = {};
  const allSeries: number[] = [];
  const allPos: PosResult[] = [];
  for (const tf of tfs) {
    const t = tradesSrc[tf]?.[id] || { is: emptyTrade(), oos: emptyTrade() };
    is = mergeTrade(is, t.is); oos = mergeTrade(oos, t.oos);
    const ser = seriesSrc[tf]?.[id] || [];
    const pl = vp.pos[tf]?.[id] || [];
    allSeries.push(...ser); allPos.push(...pl);
    byTf[tf] = {
      ...tradeSummary(mergeTrade(t.is, t.oos)),
      is: tradeSummary(t.is), oos: tradeSummary(t.oos),
      tokensWithTrades: ser.length, tokensProfitable: ser.filter((x) => x > 0).length,
      position: posSummary(pl),
    };
  }
  const all = tradeSummary(mergeTrade(is, oos));
  const isS = tradeSummary(is), oosS = tradeSummary(oos);
  const tokensProfitable = allSeries.filter((x) => x > 0).length;
  const robust =
    all.trades >= ROBUST.minTrades && oosS.trades >= ROBUST.minOosTrades &&
    (isS.avgReturn ?? 0) > 0 && (oosS.avgReturn ?? 0) > 0 &&
    (all.tStat ?? 0) >= ROBUST.minT &&
    allSeries.length > 0 && tokensProfitable / allSeries.length >= ROBUST.minTokenShare;
  return { all: { ...all, is: isS, oos: oosS, tokensWithTrades: allSeries.length, tokensProfitable, position: posSummary(allPos) }, byTf, robust };
}

function finalize(part: Part, source: string) {
  const tfs = Object.keys(part.read).filter((tf) => part.tokens.some((t) => t.series.some((s) => s.tf === tf)));
  const strategies = STRATEGIES.filter((s) => typeof s.run === "function").map((s) => {
    const raw = summarizeVariant(part.v.raw, s.id, tfs);
    const trend = summarizeVariant(part.v.trend, s.id, tfs);
    return {
      id: s.id, name: s.name, category: s.category,
      categoryLabel: (CATEGORY_LABELS as Record<string, string>)[s.category] || s.category,
      ...raw,
      trend,
      r1: summarizeVariant(part.v.raw, s.id, tfs, "r1"),
      trendR1: summarizeVariant(part.v.trend, s.id, tfs, "r1"),
    };
  });

  const read: Record<string, any> = {};
  for (const tf of tfs) {
    const r = part.read[tf];
    const b = (x: { n: number; hits: number; sumFwd: number }) => ({ n: x.n, hitRate: x.n ? pct(x.hits / x.n) : null, avgForward: x.n ? pct(x.sumFwd / x.n) : null });
    read[tf] = { buy: b(r.buy), sell: b(r.sell), neutral: b(r.neutral), baseline: { n: r.all.n, upRate: r.all.n ? pct(r.all.hits / r.all.n) : null, avgForward: r.all.n ? pct(r.all.sumFwd / r.all.n) : null } };
  }
  const hold: Record<string, { median: number; tokens: number }> = {};
  for (const tf of tfs) {
    const hs = part.tokens.flatMap((t) => t.series.filter((x) => x.tf === tf).map((x) => x.hold));
    hold[tf] = { median: pct(median(hs)), tokens: hs.length };
  }

  return {
    generatedAt: new Date().toISOString(),
    source,
    method: {
      warmupBars: WARMUP, maxHoldBars: MAX_HOLD, horizonBars: HORIZON, roundTripCostPct: ROUND_TRIP_COST * 100,
      switchCostPct: SWITCH_COST * 100, minHoldBars: MIN_HOLD, inSampleShare: IS_SHARE, timeframes: tfs, robust: ROBUST,
      windowYears: YEARS, trendFilter: `long only above, short only below the ${WARMUP}-bar average close`,
    },
    tokens: part.tokens.map((t) => ({ ...t, series: t.series.map((x) => ({ ...x, hold: pct(x.hold) })) })),
    skipped: part.skipped,
    hold,
    read,
    strategies,
  };
}

function runChild(tokens: string[], out: string): Promise<void> {
  const pass = Object.entries(ARGS).filter(([k]) => !["parallel", "tokens", "out", "merge"].includes(k)).map(([k, v]) => `--${k}=${v}`);
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [...process.execArgv, process.argv[1], `--tokens=${tokens.join(",")}`, `--out=${out}`, ...pass], { stdio: "inherit", env: process.env });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`part exited with ${code}`))));
  });
}

async function main() {
  mkdirSync("data", { recursive: true });
  console.log(`Source: ${SOURCE}. Timeframes: ${TIMEFRAMES.map((t) => `${t.tf} (${t.target} candles)`).join(", ")}.`);
  if (!KEY && YEARS && YEARS > 0.5) console.log("Warning: without COINGECKO_API_KEY only the last 180 days are available.");

  if (ARGS.merge) {
    const parts = String(ARGS.merge).split(",").map((f) => JSON.parse(readFileSync(f, "utf8")) as Part);
    const merged = mergeParts(parts);
    writeFileSync("data/backtest.json", JSON.stringify(finalize(merged, merged.source || SOURCE)));
    console.log("wrote data/backtest.json");
    return;
  }

  const n = ARGS.parallel && !ARGS.tokens ? Math.max(1, Math.min(8, Number(ARGS.parallel))) : 1;
  if (n > 1) {
    const groups: string[][] = Array.from({ length: n }, () => []);
    BASKET.forEach((b, i) => groups[i % n].push(b.symbol));
    const files = groups.map((_, i) => join(tmpdir(), `talons-bt-part-${i}.json`));
    await Promise.all(groups.map((g, i) => runChild(g, files[i])));
    const merged = mergeParts(files.map((f) => JSON.parse(readFileSync(f, "utf8")) as Part));
    writeFileSync("data/backtest.json", JSON.stringify(finalize(merged, SOURCE)));
    files.forEach((f) => { if (existsSync(f)) unlinkSync(f); });
    console.log("wrote data/backtest.json");
    return;
  }

  const part = await runPart(ARGS.tokens ? String(ARGS.tokens).split(",") : null);
  if (ARGS.out) { writeFileSync(String(ARGS.out), JSON.stringify({ ...part, source: SOURCE })); console.log(`wrote ${ARGS.out}`); }
  else { writeFileSync("data/backtest.json", JSON.stringify(finalize(part, SOURCE))); console.log("wrote data/backtest.json"); }
}

main().catch((e) => { console.error(e); process.exit(1); });
