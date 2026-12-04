// Past Compass reads for the price chart. For each of the last bars, every
// strategy sees the same window the live read uses (the LIVE_WINDOW candles up
// to and including that bar), and the votes are reduced with the live engine's
// own threshold. A marker is placed where the read turns Buy or Sell.
// The live engine (lib/direction.ts) is only imported, never changed.
import { STRATEGIES } from "./registry";
import { Candle } from "./indicators";
import { toDir, MIN_CANDLES, Dir } from "./direction";

export const LIVE_WINDOW = 300; // the live read runs on 300 candles
export const HISTORY_BARS = 120;
// The bar-by-bar read swings a lot, so a side change only counts when the read
// is at least SIGNAL_THRESHOLD on the new side for CONFIRM_BARS candles in a row.
// The arrow sits on the confirming candle, when the signal is known.
export const SIGNAL_THRESHOLD = 0.3;
export const CONFIRM_BARS = 2;

export interface SignalPoint { time: number; dir: Dir; score: number; long: number; short: number }
export interface SignalMarker { time: number; side: "buy" | "sell"; score: number }

const runnable = STRATEGIES.filter((s) => typeof s.run === "function");

function readAt(window: Candle[]): { long: number; short: number } {
  let long = 0, short = 0;
  for (const s of runnable) {
    try {
      const sig = s.run!(window);
      if (sig?.signal === "long") long++;
      else if (sig?.signal === "short") short++;
    } catch { /* skip strategy */ }
  }
  return { long, short };
}

export function signalHistory(candles: Candle[], bars = HISTORY_BARS): { points: SignalPoint[]; markers: SignalMarker[] } {
  const points: SignalPoint[] = [];
  const first = Math.max(MIN_CANDLES - 1, candles.length - bars);
  for (let i = first; i < candles.length; i++) {
    const window = candles.slice(Math.max(0, i - LIVE_WINDOW + 1), i + 1);
    const { long, short } = readAt(window);
    const tot = long + short;
    const score = tot ? (long - short) / tot : 0;
    points.push({ time: candles[i].time, dir: toDir(score), score: Math.round(score * 100) / 100, long, short });
  }
  // A marker where the read changes side and holds it (see SIGNAL_THRESHOLD and CONFIRM_BARS)
  const markers: SignalMarker[] = [];
  let side = 0, cand = 0, run = 0;
  for (const p of points) {
    const want = p.score >= SIGNAL_THRESHOLD ? 1 : p.score <= -SIGNAL_THRESHOLD ? -1 : 0;
    if (want !== 0 && want !== side) {
      if (want === cand) run++; else { cand = want; run = 1; }
      if (run >= CONFIRM_BARS) {
        if (side !== 0) markers.push({ time: p.time, side: want === 1 ? "buy" : "sell", score: p.score });
        side = want; cand = 0; run = 0;
      }
    } else { cand = 0; run = 0; }
  }
  return { points, markers };
}
