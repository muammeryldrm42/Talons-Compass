// Direction engine: runs every strategy on one candle series and reduces the
// result to a single direction with a strength score.
import { STRATEGIES, CATEGORY_LABELS } from "./registry";
import { Candle } from "./indicators";

export const TIMEFRAMES = ["15m", "1h", "4h", "1d"] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];
export type Dir = "bullish" | "bearish" | "neutral";

// Weight of each timeframe in the overall read
export const TF_WEIGHT: Record<Timeframe, number> = { "15m": 0.15, "1h": 0.2, "4h": 0.3, "1d": 0.35 };

export const MIN_CANDLES = 60;
const DIR_THRESHOLD = 0.15;

export interface TopSignal { id: string; name: string; category: string; side: "long" | "short"; confidence: number; reason: string }
export interface FamilyRead { category: string; label: string; long: number; short: number }

export interface TfRead {
  tf: Timeframe;
  ok: boolean;          // enough candles to evaluate
  candles: number;
  long: number;
  short: number;
  evaluated: number;    // strategies that ran without error
  score: number;        // (long - short) / (long + short), -1..1
  dir: Dir;
  strength: number;     // share of firing strategies on the winning side, 0..1
  families: FamilyRead[];
  top: TopSignal[];
  lastClose: number;
}

export interface Overall { dir: Dir; score: number; strong: boolean; tfAvailable: number }

const runnable = STRATEGIES.filter((s) => typeof s.run === "function");
export const STRATEGY_COUNT = runnable.length;

export function toDir(score: number): Dir {
  if (score >= DIR_THRESHOLD) return "bullish";
  if (score <= -DIR_THRESHOLD) return "bearish";
  return "neutral";
}

export function readTimeframe(tf: Timeframe, candles: Candle[]): TfRead {
  const empty: TfRead = { tf, ok: false, candles: candles.length, long: 0, short: 0, evaluated: 0, score: 0, dir: "neutral", strength: 0, families: [], top: [], lastClose: candles.at(-1)?.close ?? 0 };
  if (candles.length < MIN_CANDLES) return empty;

  let long = 0, short = 0, evaluated = 0;
  const fam: Record<string, { long: number; short: number }> = {};
  const fired: TopSignal[] = [];

  for (const s of runnable) {
    try {
      const sig = s.run!(candles);
      evaluated++;
      if (sig && (sig.signal === "long" || sig.signal === "short")) {
        if (sig.signal === "long") long++; else short++;
        const f = (fam[s.category] ||= { long: 0, short: 0 });
        f[sig.signal]++;
        fired.push({ id: s.id, name: s.name, category: s.category, side: sig.signal, confidence: sig.confidence ?? 0, reason: sig.reason || "" });
      }
    } catch { /* strategy failed on this series, skip */ }
  }

  const tot = long + short;
  const score = tot > 0 ? (long - short) / tot : 0;
  const families = Object.entries(fam)
    .map(([category, c]) => ({ category, label: (CATEGORY_LABELS as Record<string, string>)[category] || category, long: c.long, short: c.short }))
    .sort((a, b) => (b.long + b.short) - (a.long + a.short));
  const top = fired.sort((a, b) => b.confidence - a.confidence).slice(0, 8);

  return {
    tf, ok: true, candles: candles.length, long, short, evaluated, score,
    dir: toDir(score), strength: tot > 0 ? Math.max(long, short) / tot : 0,
    families, top, lastClose: candles.at(-1)?.close ?? 0,
  };
}

export function overall(reads: TfRead[]): Overall {
  const ok = reads.filter((r) => r.ok && r.long + r.short > 0);
  if (!ok.length) return { dir: "neutral", score: 0, strong: false, tfAvailable: 0 };
  const wSum = ok.reduce((a, r) => a + TF_WEIGHT[r.tf], 0);
  const score = ok.reduce((a, r) => a + r.score * TF_WEIGHT[r.tf], 0) / wSum;
  const dir = toDir(score);
  const strong = dir !== "neutral" && ok.length >= 3 && ok.every((r) => r.dir === dir);
  return { dir, score, strong, tfAvailable: ok.length };
}
