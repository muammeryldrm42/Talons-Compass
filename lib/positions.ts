// Positions the user watches, kept in this browser only, and the rules that turn
// two snapshots of a token into alerts.
export interface Snap {
  found: boolean; mint: string; symbol: string; image: string | null; price: number; liquidity: number;
  mintAuthority: boolean | null; freezeAuthority: boolean | null; honeypot: boolean | null; top10: number | null;
  risks: string[]; smartIn: number | null; smartKnown: number | null; read: string | null; read4h: string | null; at: string;
  pool?: string;
}
export interface Alert { at: string; text: string; kind: "target" | "stop" | "danger" | "info" }
export interface Position {
  id: string; mint: string; symbol: string; image: string | null;
  entry: number; size: number; units: number; tp1: number; tp2: number; stop: number; addedAt: string;
  base: { liqPeak: number; top10: number | null; smartIn: number | null; mintAuthority: boolean | null; freezeAuthority: boolean | null; honeypot: boolean | null; risks: string[]; read: string | null; read4h: string | null } | null;
  last: Snap | null;
  hit: { tp1: boolean; tp2: boolean; stop: boolean; liqDrop: boolean; flipNear?: boolean };
  alerts: Alert[];
  // The price below which the overall read turns against the position, from /api/flip
  flip?: { price: number; to: string; at: string } | null;
}

export const STORE = "tc-positions";
export const MAX_POSITIONS = 10;
const LIQ_DROP = 0.3;
const TOP10_JUMP = 10;
const SMART_EXIT = 5;

export function loadPositions(): Position[] {
  try { const v = JSON.parse(localStorage.getItem(STORE) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function savePositions(list: Position[]) {
  try { localStorage.setItem(STORE, JSON.stringify(list)); } catch { /* storage full or blocked */ }
}
export function addPosition(p: Omit<Position, "id" | "addedAt" | "base" | "last" | "hit" | "alerts">): { ok: boolean; reason?: string } {
  const list = loadPositions();
  if (list.length >= MAX_POSITIONS) return { ok: false, reason: `You can watch up to ${MAX_POSITIONS} positions. Remove one first.` };
  list.unshift({ ...p, id: `${p.mint}-${Date.now()}`, addedAt: new Date().toISOString(), base: null, last: null, hit: { tp1: false, tp2: false, stop: false, liqDrop: false }, alerts: [] });
  savePositions(list);
  return { ok: true };
}

const fmt = (n: number) => (n >= 1 ? `$${n.toFixed(n >= 100 ? 2 : 4)}` : `$${n.toPrecision(3)}`);
const side = (d: string | null) => (d === "bullish" ? "Buy" : d === "bearish" ? "Sell" : "Neutral");

// Compares a new snapshot with what the position last saw; returns the alerts and the updated position
export function compare(p: Position, s: Snap): { next: Position; fresh: Alert[] } {
  const now = new Date().toISOString();
  const fresh: Alert[] = [];
  const add = (text: string, kind: Alert["kind"]) => fresh.push({ at: now, text, kind });
  const hit = { ...p.hit };

  if (!p.base) {
    const base = { liqPeak: s.liquidity, top10: s.top10, smartIn: s.smartIn, mintAuthority: s.mintAuthority, freezeAuthority: s.freezeAuthority, honeypot: s.honeypot, risks: s.risks, read: s.read, read4h: s.read4h };
    if (s.price >= p.tp1) hit.tp1 = true;
    if (s.price >= p.tp2) hit.tp2 = true;
    if (s.price <= p.stop) hit.stop = true;
    return { next: { ...p, base, last: s, hit }, fresh };
  }
  const b = { ...p.base };

  // The plan's own levels
  if (!hit.tp2 && s.price >= p.tp2) { hit.tp2 = true; hit.tp1 = true; add(`${p.symbol} reached the second target (${fmt(p.tp2)}). Your plan: sell the rest.`, "target"); }
  else if (!hit.tp1 && s.price >= p.tp1) { hit.tp1 = true; add(`${p.symbol} reached the first target (${fmt(p.tp1)}). Your plan: sell half.`, "target"); }
  if (!hit.stop && s.price <= p.stop) { hit.stop = true; add(`${p.symbol} fell to your stop (${fmt(p.stop)}). Your plan: sell everything.`, "stop"); }
  if (hit.stop && s.price > p.stop * 1.03) hit.stop = false;

  // Signs of a rug or a change for the worse
  b.liqPeak = Math.max(b.liqPeak, s.liquidity);
  if (!hit.liqDrop && b.liqPeak > 0 && s.liquidity < b.liqPeak * (1 - LIQ_DROP)) {
    hit.liqDrop = true;
    add(`${p.symbol} liquidity fell ${Math.round((1 - s.liquidity / b.liqPeak) * 100)}% from its high while you watched: money is leaving the pool.`, "danger");
  }
  if (hit.liqDrop && s.liquidity > b.liqPeak * 0.9) hit.liqDrop = false;
  if (b.mintAuthority === false && s.mintAuthority === true) add(`${p.symbol} mint authority is active again: new tokens can be created.`, "danger");
  if (b.freezeAuthority === false && s.freezeAuthority === true) add(`${p.symbol} freeze authority is active again: wallets can be frozen.`, "danger");
  if (b.honeypot === false && s.honeypot === true) add(`${p.symbol} is now flagged as a honeypot.`, "danger");
  b.mintAuthority = s.mintAuthority ?? b.mintAuthority; b.freezeAuthority = s.freezeAuthority ?? b.freezeAuthority; b.honeypot = s.honeypot ?? b.honeypot;
  if (b.top10 !== null && s.top10 !== null && s.top10 - b.top10 >= TOP10_JUMP) { add(`${p.symbol}: the 10 largest real wallets now hold ${s.top10.toFixed(0)}%, up from ${b.top10.toFixed(0)}%.`, "danger"); b.top10 = s.top10; }
  else if (s.top10 !== null && b.top10 === null) b.top10 = s.top10;
  const newRisks = s.risks.filter((r) => !b.risks.includes(r));
  if (newRisks.length) add(`${p.symbol} pool: ${newRisks.join(", ")}.`, "danger");
  b.risks = s.risks;
  if (b.smartIn !== null && s.smartIn !== null && b.smartIn - s.smartIn >= SMART_EXIT) { add(`${b.smartIn - s.smartIn} of the most profitable ${p.symbol} wallets sold out while you watched.`, "danger"); b.smartIn = s.smartIn; }
  else if (s.smartIn !== null && (b.smartIn === null || s.smartIn > b.smartIn)) b.smartIn = s.smartIn;

  // The read turning
  if (b.read4h && s.read4h && b.read4h !== s.read4h && (s.read4h === "bearish" || b.read4h === "bearish")) add(`${p.symbol} 4 hour read turned from ${side(b.read4h)} to ${side(s.read4h)}.`, s.read4h === "bearish" ? "danger" : "info");
  if (s.read4h) b.read4h = s.read4h;
  if (b.read && s.read && b.read !== s.read && (s.read === "bearish" || b.read === "bearish")) add(`${p.symbol} overall read turned from ${side(b.read)} to ${side(s.read)}.`, s.read === "bearish" ? "danger" : "info");
  if (s.read) b.read = s.read;

  return { next: { ...p, base: b, last: s, hit, alerts: [...fresh, ...p.alerts].slice(0, 20) }, fresh };
}

// Flip price watch: warns once when the price comes within 2% of the level where the
// overall read turns Sell (or loses Buy, when no Sell level is within reach)
const FLIP_NEAR = 0.02;
const FLIP_RESET = 0.05;
interface FlipLevel { price: number; to: string }
export function flipLevel(o: { dir: string; down: FlipLevel | null; sell: FlipLevel | null } | null): FlipLevel | null {
  if (!o) return null;
  if (o.sell) return { price: o.sell.price, to: o.sell.to };
  if (o.dir === "bullish" && o.down) return { price: o.down.price, to: o.down.to };
  return null;
}
export function flipCheck(p: Position, price: number, level: FlipLevel | null): { next: Position; fresh: Alert[] } {
  const now = new Date().toISOString();
  const fresh: Alert[] = [];
  const hit = { ...p.hit };
  if (!level) return { next: { ...p, flip: null }, fresh };
  const dist = price / level.price - 1;
  if (!hit.flipNear && dist >= 0 && dist <= FLIP_NEAR) {
    hit.flipNear = true;
    fresh.push({
      at: now,
      kind: level.to === "bearish" ? "danger" : "info",
      text: `${p.symbol} is ${(dist * 100).toFixed(1)}% above ${fmt(level.price)}, the flip price where the overall Compass read turns ${side(level.to)}.`,
    });
  }
  if (dist > FLIP_RESET) hit.flipNear = false;
  return { next: { ...p, hit, flip: { ...level, at: now }, alerts: [...fresh, ...p.alerts].slice(0, 20) }, fresh };
}
