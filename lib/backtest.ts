// Walk-forward backtest of every strategy and of the Compass read.
// This file is only used by the backtest script. The live signal engine
// (lib/direction.ts) does not import it.
//
// At each bar i (after a warm-up) every strategy sees only the WARMUP candles
// up to and including bar i. Its vote is scored in two variants at once:
//   raw:   every signal is taken
//   trend: a long signal is only taken while the close is above the average
//          close of the window (a 200-bar moving average), a short signal only
//          while it is below. Exits are never filtered.
// For each variant:
// 1. Trade engine: a signal opens a trade at bar i's close, managed on later
//    bars with the strategy's own stop and first target. The stop counts
//    first if both are hit in one bar, a trade times out after MAX_HOLD bars,
//    one trade at a time, ROUND_TRIP_COST per trade. Trades opened in the
//    first IS_SHARE of the series are in-sample, the rest out-of-sample.
// 2. Position engine (long only, spot): a buy vote buys and holds, a sell
//    vote moves to cash, no vote keeps the position. A new position is held
//    at least MIN_HOLD bars and each switch pays SWITCH_COST.
// The Compass read (all votes, no filter) is scored against the price
// HORIZON bars later.
import { STRATEGIES } from "./registry";
import { Candle } from "./indicators";

export const WARMUP = 200;
export const MAX_HOLD = 48;
export const HORIZON = 24;
// Trading costs. Default is zero (results before costs); the backtest script can set them.
export let ROUND_TRIP_COST = 0;
export let SWITCH_COST = 0;
export function setCosts(roundTrip: number) { ROUND_TRIP_COST = roundTrip; SWITCH_COST = roundTrip / 2; }
export const MIN_HOLD = 8;
export const IS_SHARE = 0.7;
export const VARIANTS = ["raw", "trend"] as const;
export type Variant = (typeof VARIANTS)[number];
// Exit rules for the trade engine: the strategy's own first target, or a target
// one stop-distance away (1R, a 1:1 reward to risk). Stops are the same in both.
export const EXITS = ["own", "r1"] as const;
export type Exit = (typeof EXITS)[number];
const DIR_THRESHOLD = 0.15;

export interface TradeStats {
  trades: number; wins: number; sumRet: number; sumSq: number;
  grossWin: number; grossLoss: number; bars: number;
  tp: number; sl: number; timeout: number;
}
export interface PosResult { ret: number; hold: number; maxDD: number; sharpe: number; exposure: number; switches: number }
export interface ReadStats { n: number; hits: number; sumFwd: number }
export interface ReadResult { buy: ReadStats; sell: ReadStats; neutral: ReadStats; all: ReadStats }

export const emptyTrade = (): TradeStats => ({ trades: 0, wins: 0, sumRet: 0, sumSq: 0, grossWin: 0, grossLoss: 0, bars: 0, tp: 0, sl: 0, timeout: 0 });
export const emptyRead = (): ReadResult => ({
  buy: { n: 0, hits: 0, sumFwd: 0 }, sell: { n: 0, hits: 0, sumFwd: 0 },
  neutral: { n: 0, hits: 0, sumFwd: 0 }, all: { n: 0, hits: 0, sumFwd: 0 },
});

export function mergeTrade(a: TradeStats, b: TradeStats): TradeStats {
  const o = emptyTrade();
  (Object.keys(o) as (keyof TradeStats)[]).forEach((k) => { o[k] = (a[k] || 0) + (b[k] || 0); });
  return o;
}
export function mergeRead(a: ReadResult, b: ReadResult): ReadResult {
  const m = (x: ReadStats, y: ReadStats) => ({ n: x.n + y.n, hits: x.hits + y.hits, sumFwd: x.sumFwd + y.sumFwd });
  return { buy: m(a.buy, b.buy), sell: m(a.sell, b.sell), neutral: m(a.neutral, b.neutral), all: m(a.all, b.all) };
}

interface Open { side: "long" | "short"; entry: number; sl: number; tp: number; openedAt: number; oos: boolean }
interface PosState { in: boolean; lockUntil: number; eq: number; peak: number; maxDD: number; sum: number; sumSq: number; n: number; exposure: number; switches: number }
interface TradeState { is: TradeStats; oos: TradeStats; open: Open | null }
interface VarState { t: Record<Exit, TradeState>; pos: PosState }

const newTrade = (): TradeState => ({ is: emptyTrade(), oos: emptyTrade(), open: null });
const newVar = (): VarState => ({
  t: { own: newTrade(), r1: newTrade() },
  pos: { in: false, lockUntil: -1, eq: 1, peak: 1, maxDD: 0, sum: 0, sumSq: 0, n: 0, exposure: 0, switches: 0 },
});

function closeTrade(st: TradeStats, side: "long" | "short", entry: number, exit: number, held: number, how: "tp" | "sl" | "timeout") {
  const gross = side === "long" ? (exit - entry) / entry : (entry - exit) / entry;
  const net = gross - ROUND_TRIP_COST;
  st.trades++; st.sumRet += net; st.sumSq += net * net; st.bars += held; st[how]++;
  if (net > 0) { st.wins++; st.grossWin += net; } else st.grossLoss += -net;
}

export interface VariantResult { is: TradeStats; oos: TradeStats; r1: { is: TradeStats; oos: TradeStats }; pos: PosResult }
export interface SeriesResult {
  perStrategy: Record<string, Record<Variant, VariantResult>>;
  read: ReadResult;
  hold: number;
  evaluatedBars: number;
}

export function backtestSeries(candles: Candle[], barsPerYear: number): SeriesResult {
  const runnable = STRATEGIES.filter((s) => typeof s.run === "function");
  const last = candles.length - 1;
  const start = WARMUP - 1;
  const split = start + Math.floor((last - start) * IS_SHARE);
  const state: Record<string, Record<Variant, VarState>> = {};
  for (const s of runnable) state[s.id] = { raw: newVar(), trend: newVar() };
  const read = emptyRead();
  let evaluatedBars = 0;

  // Rolling sum for the window average (trend filter)
  let winSum = 0;
  for (let k = start - WARMUP + 1; k <= start; k++) winSum += candles[k].close;

  for (let i = start; i < last; i++) {
    const bar = candles[i];
    if (i > start) winSum += bar.close - candles[i - WARMUP].close;
    const avg = winSum / WARMUP;
    const above = bar.close > avg;

    // 1. Manage open trades on this bar
    for (const s of runnable) {
      for (const v of VARIANTS) for (const x of EXITS) {
        const st = state[s.id][v].t[x];
        const t = st.open;
        if (!t || t.openedAt >= i) continue;
        const held = i - t.openedAt;
        let exit: number | null = null; let how: "tp" | "sl" | "timeout" = "timeout";
        if (t.side === "long") {
          if (bar.low <= t.sl) { exit = t.sl; how = "sl"; } else if (bar.high >= t.tp) { exit = t.tp; how = "tp"; }
        } else {
          if (bar.high >= t.sl) { exit = t.sl; how = "sl"; } else if (bar.low <= t.tp) { exit = t.tp; how = "tp"; }
        }
        if (exit === null && held >= MAX_HOLD) { exit = bar.close; how = "timeout"; }
        if (exit !== null) { closeTrade(t.oos ? st.oos : st.is, t.side, t.entry, exit, held, how); st.open = null; }
      }
    }

    // 2. Votes on the window ending at bar i
    const win = candles.slice(i - WARMUP + 1, i + 1);
    const next = (candles[i + 1].close - bar.close) / bar.close;
    let long = 0, short = 0;
    for (const s of runnable) {
      let sig;
      try { sig = s.run!(win); } catch { sig = null; }
      const side = sig && (sig.signal === "long" || sig.signal === "short") ? sig.signal : null;
      if (side === "long") long++; else if (side === "short") short++;

      // Trade levels, rebased onto the actual close
      let levels: { sl: number; tp: number } | null = null;
      if (side && sig) {
        const ref = sig.entry > 0 ? sig.entry : bar.close;
        const tp0 = sig.take_profit?.[0];
        if (sig.stop_loss > 0 && tp0 && tp0 > 0) {
          const slPct = (sig.stop_loss - ref) / ref, tpPct = (tp0 - ref) / ref;
          const ok = side === "long" ? slPct < 0 && tpPct > 0 : slPct > 0 && tpPct < 0;
          if (ok && Math.abs(slPct) <= 0.5 && Math.abs(tpPct) <= 2) levels = { sl: slPct, tp: tpPct };
        }
      }

      for (const v of VARIANTS) {
        const st = state[s.id][v];
        // Trend filter gates new entries only
        const allowed = !side ? false : v === "raw" ? true : side === "long" ? above : !above;

        // Position engine: long or cash. Sell votes always exit; buys need the filter.
        const p = st.pos;
        let r = 0;
        if (side && i > p.lockUntil) {
          if (side === "long" && !p.in && allowed) { p.in = true; p.lockUntil = i + MIN_HOLD; p.switches++; r -= SWITCH_COST; }
          else if (side === "short" && p.in) { p.in = false; p.lockUntil = i + MIN_HOLD; p.switches++; r -= SWITCH_COST; }
        }
        if (p.in) { r += next; p.exposure++; }
        p.eq *= 1 + r; p.peak = Math.max(p.peak, p.eq); p.maxDD = Math.min(p.maxDD, p.eq / p.peak - 1);
        p.sum += r; p.sumSq += r * r; p.n++;

        // Trade engine, once per exit rule
        if (allowed && levels && side) {
          for (const x of EXITS) {
            const ts = st.t[x];
            if (ts.open) continue;
            const tpPct = x === "own" ? levels.tp : -levels.sl;
            ts.open = { side, entry: bar.close, sl: bar.close * (1 + levels.sl), tp: bar.close * (1 + tpPct), openedAt: i, oos: i >= split };
          }
        }
      }
    }
    evaluatedBars++;

    // 3. Compass read vs the price HORIZON bars later
    if (i + HORIZON <= last) {
      const tot = long + short;
      const score = tot ? (long - short) / tot : 0;
      const fwd = (candles[i + HORIZON].close - bar.close) / bar.close;
      const dir = score >= DIR_THRESHOLD ? "buy" : score <= -DIR_THRESHOLD ? "sell" : "neutral";
      read[dir].n++; read[dir].sumFwd += fwd;
      if ((dir === "buy" && fwd > 0) || (dir === "sell" && fwd < 0)) read[dir].hits++;
      read.all.n++; read.all.sumFwd += fwd; if (fwd > 0) read.all.hits++;
    }
  }

  const hold = (candles[last].close - candles[start].close) / candles[start].close;
  const perStrategy: SeriesResult["perStrategy"] = {};
  for (const s of runnable) {
    const out = {} as Record<Variant, VariantResult>;
    for (const v of VARIANTS) {
      const st = state[s.id][v], p = st.pos;
      const mean = p.n ? p.sum / p.n : 0;
      const sd = p.n ? Math.sqrt(Math.max(0, p.sumSq / p.n - mean * mean)) : 0;
      out[v] = { is: st.t.own.is, oos: st.t.own.oos, r1: { is: st.t.r1.is, oos: st.t.r1.oos }, pos: { ret: p.eq - 1, hold, maxDD: p.maxDD, sharpe: sd > 0 ? (mean / sd) * Math.sqrt(barsPerYear) : 0, exposure: p.n ? p.exposure / p.n : 0, switches: p.switches } };
    }
    perStrategy[s.id] = out;
  }
  return { perStrategy, read, hold, evaluatedBars };
}
