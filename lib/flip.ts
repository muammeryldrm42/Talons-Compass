// Flip prices: the prices at which the Compass read would change.
// The engine is not touched. The latest candle is given a different close and every
// strategy runs again; a scan and a binary search find the nearest price above and
// below the current one where the read changes side.
import { Candle } from "@/lib/indicators";
import { TIMEFRAMES, Timeframe, readTimeframe, overall, Dir, MIN_CANDLES, TfRead } from "@/lib/direction";
import { candlesFor, ADDR } from "@/lib/read";

// Price moves tried on each side, as a fraction of the current price
const STEPS = [0.01, 0.02, 0.03, 0.045, 0.06, 0.08, 0.1, 0.13, 0.16, 0.2, 0.25, 0.3];
export const FLIP_RANGE = 30; // percent
const REFINE = 5;
const BUDGET_MS = 45_000;

export interface Flip { price: number; pct: number; to: Dir }
// up and down: the nearest price where the read changes at all.
// buy: the nearest price above where it becomes Buy; sell: the nearest price below where it becomes Sell.
export interface FlipRow { tf: Timeframe | "overall"; ok: boolean; price: number; dir: Dir; score: number; up: Flip | null; down: Flip | null; buy: Flip | null; sell: Flip | null }
export interface FlipResult { pool: string; mint: string; range: number; overall: FlipRow; timeframes: FlipRow[]; partial: boolean; updated: number }

type Res = { dir: Dir; score: number; long: number; short: number };

// The latest candle with a different close; high and low stretch to include it, volume stays
function withClose(c: Candle[], p: number): Candle[] {
  const last = c[c.length - 1];
  const out = c.slice(0, -1);
  out.push({ ...last, close: p, high: Math.max(last.high, p), low: Math.min(last.low, p) });
  return out;
}

export async function flipPrices(pool: string, mint: string): Promise<FlipResult> {
  const token = ADDR.test(mint) ? mint : "base";
  const series = await Promise.all(
    TIMEFRAMES.map(async (tf) => {
      try { return { tf, candles: await candlesFor(pool, token, tf) }; }
      catch { return { tf, candles: [] as Candle[] }; }
    })
  );
  const t0 = Date.now();
  let partial = false;
  const usable = series.filter((s) => s.candles.length >= MIN_CANDLES);
  const memo = new Map<string, Res>();

  // Everything is evaluated as a ratio of each timeframe's own latest close, so the
  // timeframes move together and grid points are shared between them
  const evalTf = (tf: Timeframe, ratio: number): Res => {
    const key = `${tf}:${ratio.toFixed(7)}`;
    const hit = memo.get(key);
    if (hit) return hit;
    const s = usable.find((x) => x.tf === tf)!;
    const last = s.candles[s.candles.length - 1].close;
    const r = readTimeframe(tf, ratio === 1 ? s.candles : withClose(s.candles, last * ratio));
    const res = { dir: r.dir, score: r.score, long: r.long, short: r.short };
    memo.set(key, res);
    return res;
  };
  // The overall read exactly as the engine weighs it, from the same per-timeframe votes
  const evalOverall = (ratio: number): Res => {
    const reads = usable.map((s) => ({ ...evalTf(s.tf, ratio), tf: s.tf, ok: true }) as unknown as TfRead);
    const o = overall(reads);
    return { dir: o.dir, score: o.score, long: 0, short: 0 };
  };

  // Scan outward until hit() is true, then narrow the gap down to a fraction of a percent
  const search = (at: (ratio: number) => Res, hit: (r: Res) => boolean, sign: 1 | -1): Flip | null => {
    let prev = 1;
    for (const s of STEPS) {
      if (Date.now() - t0 > BUDGET_MS) { partial = true; return null; }
      const ratio = 1 + sign * s;
      const r = at(ratio);
      if (hit(r)) {
        let a = prev, b = ratio, to = r.dir;
        for (let i = 0; i < REFINE; i++) {
          const m = (a + b) / 2;
          const rm = at(m);
          if (hit(rm)) { b = m; to = rm.dir; } else a = m;
        }
        return { price: b, pct: (b - 1) * 100, to };
      }
      prev = ratio;
    }
    return null;
  };

  const rowFor = (tf: Timeframe | "overall", at: (r: number) => Res, now: number): FlipRow => {
    const base = at(1);
    const changed = (r: Res) => r.dir !== base.dir;
    const up = search(at, changed, 1);
    const down = search(at, changed, -1);
    const buy = base.dir === "bullish" ? null : up?.to === "bullish" ? up : search(at, (r) => r.dir === "bullish", 1);
    const sell = base.dir === "bearish" ? null : down?.to === "bearish" ? down : search(at, (r) => r.dir === "bearish", -1);
    const px = (f: Flip | null) => (f ? { ...f, price: now * f.price } : null);
    return { tf, ok: true, price: now, dir: base.dir, score: base.score, up: px(up), down: px(down), buy: px(buy), sell: px(sell) };
  };

  const lastOf = (tf: Timeframe) => {
    const s = series.find((x) => x.tf === tf)!;
    return s.candles.length ? s.candles[s.candles.length - 1].close : 0;
  };

  const timeframes: FlipRow[] = TIMEFRAMES.map((tf) =>
    usable.some((s) => s.tf === tf)
      ? rowFor(tf, (r) => evalTf(tf, r), lastOf(tf))
      : { tf, ok: false, price: lastOf(tf), dir: "neutral", score: 0, up: null, down: null, buy: null, sell: null }
  );
  // The overall price is the most recent close: the shortest timeframe with data
  const nowTf = usable.length ? usable[0].tf : null;
  const ov: FlipRow = nowTf
    ? rowFor("overall", evalOverall, lastOf(nowTf))
    : { tf: "overall", ok: false, price: 0, dir: "neutral", score: 0, up: null, down: null, buy: null, sell: null };

  return { pool, mint, range: FLIP_RANGE, overall: ov, timeframes, partial, updated: Date.now() };
}
