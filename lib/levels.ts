// Support and resistance: prices where the market turned more than once.
// Swing highs and lows (a candle higher or lower than its neighbours on both
// sides) are grouped when they sit within a tolerance set by recent volatility.
// Levels below the price are support, levels above are resistance.
export interface LevelCandle { time: number; open: number; high: number; low: number; close: number }
export interface Level { kind: "support" | "resistance"; price: number; touches: number; lastTouch: number; distancePct: number; edge?: boolean } // edge: the window's lowest low or highest high, used when no level repeats on that side

function atr(c: LevelCandle[], n = 14): number {
  const start = Math.max(1, c.length - 100);
  const tr: number[] = [];
  for (let i = start; i < c.length; i++) {
    const p = c[i - 1].close;
    tr.push(Math.max(c[i].high - c[i].low, Math.abs(c[i].high - p), Math.abs(c[i].low - p)));
  }
  const last = tr.slice(-Math.max(n, 1));
  return last.length ? last.reduce((a, x) => a + x, 0) / last.length : 0;
}

export function findLevels(c: LevelCandle[], perSide = 3): { levels: Level[]; price: number; tolerance: number } | null {
  if (c.length < 30) return null;
  const price = c[c.length - 1].close;
  if (!(price > 0)) return null;
  const tol = Math.max(0.6 * atr(c), price * 0.004);
  const k = c.length > 150 ? 4 : 3;

  // Swing points; the last k candles can't be confirmed yet
  const pts: { price: number; time: number }[] = [];
  for (let i = k; i < c.length - k; i++) {
    let hi = true, lo = true;
    for (let j = i - k; j <= i + k; j++) {
      if (j === i) continue;
      if (c[j].high >= c[i].high) hi = false;
      if (c[j].low <= c[i].low) lo = false;
      if (!hi && !lo) break;
    }
    if (hi) pts.push({ price: c[i].high, time: c[i].time });
    if (lo) pts.push({ price: c[i].low, time: c[i].time });
  }
  if (pts.length < 2) return null;

  // Group swing points that sit within the tolerance of each other
  pts.sort((a, b) => a.price - b.price);
  const groups: { price: number; time: number }[][] = [];
  for (const p of pts) {
    const g = groups[groups.length - 1];
    const mean = g ? g.reduce((a, x) => a + x.price, 0) / g.length : 0;
    if (g && p.price - mean <= tol) g.push(p);
    else groups.push([p]);
  }

  const all: Level[] = groups
    .filter((g) => g.length >= 2)
    .map((g) => {
      const lvl = g.reduce((a, x) => a + x.price, 0) / g.length;
      return {
        kind: lvl < price ? "support" : "resistance",
        price: lvl, touches: g.length, lastTouch: Math.max(...g.map((x) => x.time)),
        distancePct: ((lvl - price) / price) * 100,
      } as Level;
    });

  const sup = all.filter((l) => l.kind === "support").sort((a, b) => b.price - a.price).slice(0, perSide);
  const res = all.filter((l) => l.kind === "resistance").sort((a, b) => a.price - b.price).slice(0, perSide);
  // Nothing repeated on one side: show the window's extreme so the chart still has a reference
  if (!sup.length) {
    const m = c.reduce((a, x) => (x.low < a.low ? x : a), c[0]);
    if (m.low < price) sup.push({ kind: "support", price: m.low, touches: 1, lastTouch: m.time, distancePct: ((m.low - price) / price) * 100, edge: true });
  }
  if (!res.length) {
    const m = c.reduce((a, x) => (x.high > a.high ? x : a), c[0]);
    if (m.high > price) res.push({ kind: "resistance", price: m.high, touches: 1, lastTouch: m.time, distancePct: ((m.high - price) / price) * 100, edge: true });
  }
  return { levels: [...res.reverse(), ...sup], price, tolerance: tol };
}
