// Token video: a 15 second vertical clip drawn on a canvas, frame by frame, from live data.
// Runs in the browser only. Every number on screen comes from the Compass APIs.
import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import { fmtPrice } from "@/lib/format";

export type VDir = "buy" | "sell" | "neutral";
export interface VCandle { time: number; open: number; high: number; low: number; close: number }
export interface VideoData {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  logo: CanvasImageSource | null;
  tf: string;
  candles: VCandle[];
  markers: { time: number; side: "buy" | "sell" }[];
  read: { dir: VDir; strong: boolean; score: number; tf: Record<string, VDir | null> };
  summary: string;
  risks: string[];
  site: string;
  // Flip prices for the overall read, when they could be worked out
  flips?: { side: "Above" | "Below"; price: number; pct: number; to: VDir }[];
}

export const W = 1080;
export const H = 1920;
export const FPS = 30;
export const SECONDS = 15;
export const FRAMES = FPS * SECONDS;

const C = {
  paper: "#e8edf1", sheet: "#f6f8fa", ink: "#142a3e", ink2: "#4a5f73", ink3: "#8597a8", rule: "#cfd8e0",
  brass: "#a87a2a", buy: "#0c7f62", buySoft: "#d4ece4", sell: "#c03548", sellSoft: "#f6dde0", neutral: "#7b8b99",
  surface: "#ffffff", grid: "rgba(20,42,62,0.05)", onColor: "#ffffff",
};
const DISPLAY = '"Bricolage Grotesque", system-ui, sans-serif';
const BODY = '"IBM Plex Sans", system-ui, sans-serif';
const TFS = ["15m", "1h", "4h", "1d"];
const DIR_WORD: Record<VDir, string> = { buy: "Buy", sell: "Sell", neutral: "Neutral" };

// Timeline in seconds
const T = { chartIn: 0.8, candlesFrom: 1.4, candlesTo: 9.6, chipsFrom: 9.9, cardFrom: 12.1, cardTo: 12.7 };

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const ease = (x: number) => 1 - Math.pow(1 - x, 3);
const dirColor = (d: VDir | null) => (d === "buy" ? C.buy : d === "sell" ? C.sell : C.neutral);
const dirSoft = (d: VDir | null) => (d === "buy" ? C.buySoft : d === "sell" ? C.sellSoft : C.sheet);
const pct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(Math.abs(n) >= 100 ? 0 : 1)}%`;

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + "...").width > maxW) s = s.slice(0, -1);
  return s + "...";
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  let i = 0;
  for (; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(next).width > maxW && line) {
      lines.push(line);
      line = words[i];
      if (lines.length === maxLines) { line = ""; break; }
    } else line = next;
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (i < words.length && lines.length) lines[lines.length - 1] = fitText(ctx, `${lines[lines.length - 1]} ${words.slice(i).join(" ")}`, maxW);
  return lines;
}

function background(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.grid;
  for (let y = 63; y < H; y += 64) ctx.fillRect(0, y, W, 2);
}

function compassGlyph(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.lineWidth = 4;
  ctx.strokeStyle = C.ink;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = C.brass;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r + 7); ctx.lineTo(cx + 9, cy); ctx.lineTo(cx - 9, cy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.ink;
  ctx.beginPath();
  ctx.moveTo(cx, cy + r - 7); ctx.lineTo(cx + 9, cy); ctx.lineTo(cx - 9, cy); ctx.closePath(); ctx.fill();
}

function header(ctx: CanvasRenderingContext2D, d: VideoData, t: number) {
  const a = ease(seg(t, 0, 0.6));
  ctx.globalAlpha = a;
  compassGlyph(ctx, 96, 110, 34);
  ctx.fillStyle = C.ink;
  ctx.font = `700 44px ${DISPLAY}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("Talons Compass", 150, 126);
  ctx.font = `500 34px ${BODY}`;
  ctx.fillStyle = C.ink2;
  ctx.textAlign = "right";
  ctx.fillText(`${d.tf} chart`, W - 60, 124);
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;
}

function token(ctx: CanvasRenderingContext2D, d: VideoData, t: number) {
  const a = ease(seg(t, 0.15, 0.85));
  const dy = (1 - a) * 40;
  ctx.globalAlpha = a;
  // Logo
  const lx = 60, ly = 196 + dy, ls = 128;
  ctx.save();
  ctx.beginPath();
  ctx.arc(lx + ls / 2, ly + ls / 2, ls / 2, 0, Math.PI * 2);
  ctx.clip();
  if (d.logo) {
    ctx.fillStyle = C.surface;
    ctx.fillRect(lx, ly, ls, ls);
    ctx.drawImage(d.logo, lx, ly, ls, ls);
  } else {
    ctx.fillStyle = C.ink;
    ctx.fillRect(lx, ly, ls, ls);
    ctx.fillStyle = C.sheet;
    ctx.font = `800 64px ${DISPLAY}`;
    ctx.textAlign = "center";
    ctx.fillText(d.symbol.slice(0, 1).toUpperCase(), lx + ls / 2, ly + ls / 2 + 22);
    ctx.textAlign = "left";
  }
  ctx.restore();
  // Symbol and name
  ctx.fillStyle = C.ink;
  ctx.font = `800 104px ${DISPLAY}`;
  ctx.fillText(fitText(ctx, `$${d.symbol}`, W - 230 - 60), 220, 290 + dy);
  if (d.name && d.name.toLowerCase() !== d.symbol.toLowerCase()) {
    ctx.font = `500 36px ${BODY}`;
    ctx.fillStyle = C.ink2;
    ctx.fillText(fitText(ctx, d.name, W - 220 - 60), 222, 344 + dy);
  }
  // Price and 24h change
  ctx.font = `700 76px ${DISPLAY}`;
  ctx.fillStyle = C.ink;
  const price = fmtPrice(d.price);
  ctx.fillText(price, 60, 468 + dy);
  const pw = ctx.measureText(price).width;
  ctx.font = `600 40px ${BODY}`;
  const ch = `${pct(d.change24h)} 24h`;
  const cw = ctx.measureText(ch).width + 36;
  const up = d.change24h >= 0;
  ctx.fillStyle = up ? C.buySoft : C.sellSoft;
  rr(ctx, 60 + pw + 24, 414 + dy, cw, 66, 33);
  ctx.fill();
  ctx.fillStyle = up ? C.buy : C.sell;
  ctx.fillText(ch, 60 + pw + 42, 461 + dy);
  ctx.globalAlpha = 1;
}

// Chart geometry
const P = { x: 48, y: 520, w: W - 96, h: 900 };
const PLOT = { l: P.x + 36, r: P.x + P.w - 170, t: P.y + 130, b: P.y + P.h - 56 };

function chart(ctx: CanvasRenderingContext2D, d: VideoData, t: number) {
  const a = ease(seg(t, T.chartIn - 0.2, T.chartIn + 0.4));
  if (a <= 0) return;
  ctx.globalAlpha = a;
  ctx.fillStyle = C.surface;
  rr(ctx, P.x, P.y + (1 - a) * 30, P.w, P.h, 32);
  ctx.fill();
  ctx.strokeStyle = C.rule;
  ctx.lineWidth = 2;
  ctx.stroke();

  const cs = d.candles;
  const n = cs.length;
  let lo = Infinity, hi = -Infinity;
  for (const c of cs) { lo = Math.min(lo, c.low); hi = Math.max(hi, c.high); }
  const pad = (hi - lo) * 0.08 || hi * 0.05 || 1;
  lo -= pad; hi += pad;
  const y = (p: number) => PLOT.b - ((p - lo) / (hi - lo)) * (PLOT.b - PLOT.t);
  const step = (PLOT.r - PLOT.l) / n;
  const body = Math.max(3, step * 0.62);
  const x = (i: number) => PLOT.l + step * i + step / 2;

  // Grid and price labels
  ctx.font = `500 26px ${BODY}`;
  ctx.textAlign = "left";
  for (let k = 0; k <= 4; k++) {
    const p = lo + ((hi - lo) * k) / 4;
    const yy = y(p);
    ctx.fillStyle = C.grid;
    ctx.fillRect(PLOT.l, yy, PLOT.r - PLOT.l, 2);
    ctx.fillStyle = C.ink3;
    ctx.fillText(fmtPrice(p), PLOT.r + 18, yy + 9);
  }

  // Candles, revealed left to right
  const shown = seg(t, T.candlesFrom, T.candlesTo) * n;
  const full = Math.floor(shown);
  const frac = shown - full;
  for (let i = 0; i < Math.min(n, full + 1); i++) {
    const c = cs[i];
    const alpha = i < full ? 1 : frac;
    if (alpha <= 0) continue;
    ctx.globalAlpha = a * alpha;
    const col = c.close >= c.open ? C.buy : C.sell;
    ctx.fillStyle = col;
    ctx.fillRect(x(i) - 1.5, y(c.high), 3, Math.max(2, y(c.low) - y(c.high)));
    const top = y(Math.max(c.open, c.close));
    ctx.fillRect(x(i) - body / 2, top, body, Math.max(3, y(Math.min(c.open, c.close)) - top));
  }
  ctx.globalAlpha = a;

  // Last revealed price
  const lastI = Math.min(n - 1, Math.max(0, full - 1));
  if (full > 0) {
    const lp = cs[lastI].close;
    const yy = y(lp);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.beginPath(); ctx.moveTo(x(lastI), yy); ctx.lineTo(PLOT.r + 8, yy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = `600 26px ${BODY}`;
    const label = fmtPrice(lp);
    const lw = ctx.measureText(label).width + 24;
    ctx.fillStyle = C.ink;
    rr(ctx, PLOT.r + 8, yy - 22, Math.min(lw, P.x + P.w - PLOT.r - 20), 44, 10);
    ctx.fill();
    ctx.fillStyle = C.sheet;
    ctx.fillText(fitText(ctx, label, P.x + P.w - PLOT.r - 44), PLOT.r + 20, yy + 9);
  }

  // Signal arrows, landing as the chart reaches them
  const index = new Map(cs.map((c, i) => [c.time, i]));
  let lastSide: "buy" | "sell" | null = null;
  let lastAt = -1;
  let lastLabelX = -999;
  for (const m of d.markers) {
    const i = index.get(m.time);
    if (i === undefined) continue;
    const at = T.candlesFrom + ((i + 1) / n) * (T.candlesTo - T.candlesFrom);
    if (t < at) continue;
    lastSide = m.side;
    lastAt = at;
    const k = ease(seg(t, at, at + 0.35));
    const buy = m.side === "buy";
    const c = cs[i];
    const baseY = buy ? y(c.low) + 22 : y(c.high) - 22;
    const off = (1 - k) * (buy ? 80 : -80);
    const yy = baseY + off;
    ctx.globalAlpha = a * k;
    ctx.fillStyle = buy ? C.buy : C.sell;
    ctx.beginPath();
    if (buy) { ctx.moveTo(x(i), yy); ctx.lineTo(x(i) + 17, yy + 28); ctx.lineTo(x(i) - 17, yy + 28); }
    else { ctx.moveTo(x(i), yy); ctx.lineTo(x(i) + 17, yy - 28); ctx.lineTo(x(i) - 17, yy - 28); }
    ctx.closePath();
    ctx.fill();
    if (x(i) - lastLabelX > 84) {
      ctx.font = `700 24px ${BODY}`;
      ctx.textAlign = "center";
      ctx.fillText(buy ? "Buy" : "Sell", x(i), buy ? yy + 58 : yy - 38);
      ctx.textAlign = "left";
      lastLabelX = x(i);
    }
  }
  ctx.globalAlpha = a;

  // Status chip at the top of the panel
  const pop = lastAt > 0 ? 1 + 0.08 * (1 - ease(seg(t, lastAt, lastAt + 0.3))) : 1;
  const text = lastSide ? `Compass turned ${lastSide === "buy" ? "Buy" : "Sell"}` : "Reading the chart";
  ctx.font = `600 36px ${BODY}`;
  const tw = ctx.measureText(text).width + 56;
  ctx.save();
  ctx.translate(P.x + 36, P.y + 42);
  ctx.scale(pop, pop);
  ctx.fillStyle = lastSide ? dirSoft(lastSide) : C.sheet;
  rr(ctx, 0, 0, tw, 66, 33);
  ctx.fill();
  ctx.fillStyle = lastSide ? dirColor(lastSide) : C.ink2;
  ctx.fillText(text, 28, 46);
  ctx.restore();
  ctx.font = `500 28px ${BODY}`;
  ctx.fillStyle = C.ink3;
  ctx.textAlign = "right";
  ctx.fillText(`Last ${n} candles`, P.x + P.w - 36, P.y + 86);
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;
}

function chip(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, tf: string, dir: VDir | null) {
  ctx.fillStyle = dirSoft(dir);
  rr(ctx, x, y, w, h, 24);
  ctx.fill();
  ctx.strokeStyle = C.rule;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.font = `500 30px ${BODY}`;
  ctx.fillStyle = C.ink2;
  ctx.fillText(tf, x + w / 2, y + h * 0.36);
  ctx.font = `800 44px ${DISPLAY}`;
  ctx.fillStyle = dir ? dirColor(dir) : C.ink3;
  ctx.fillText(dir ? DIR_WORD[dir] : "No data", x + w / 2, y + h * 0.8);
  ctx.textAlign = "left";
}

function chips(ctx: CanvasRenderingContext2D, d: VideoData, t: number) {
  if (t < T.chipsFrom - 0.1) return;
  const top = 1470;
  ctx.globalAlpha = ease(seg(t, T.chipsFrom - 0.1, T.chipsFrom + 0.3));
  ctx.font = `500 32px ${BODY}`;
  ctx.fillStyle = C.ink2;
  ctx.fillText("The read on every timeframe", 52, top - 18);
  const gap = 16;
  const w = (W - 96 - gap * 3) / 4;
  TFS.forEach((tf, k) => {
    const start = T.chipsFrom + k * 0.4;
    const a = ease(seg(t, start, start + 0.35));
    if (a <= 0) return;
    ctx.globalAlpha = a;
    chip(ctx, 48 + k * (w + gap), top + (1 - a) * 40, w, 136, tf, d.read.tf[tf] ?? null);
  });
  ctx.globalAlpha = 1;
}

function footer(ctx: CanvasRenderingContext2D, d: VideoData, t: number) {
  ctx.globalAlpha = ease(seg(t, 0.4, 1));
  ctx.fillStyle = C.ink;
  ctx.font = `700 38px ${DISPLAY}`;
  ctx.fillText(d.site, 60, 1760);
  ctx.font = `500 30px ${BODY}`;
  ctx.fillStyle = C.ink3;
  ctx.fillText("Data by CoinGecko API", 60, 1818);
  ctx.textAlign = "right";
  ctx.fillText("Not financial advice", W - 60, 1818);
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;
}

function card(ctx: CanvasRenderingContext2D, d: VideoData, t: number) {
  const k = ease(seg(t, T.cardFrom, T.cardTo));
  if (k <= 0) return;
  const x0 = 48, w = W - 96, h = 1120;
  const y0 = 520 + (1 - k) * 1450;
  ctx.fillStyle = C.surface;
  rr(ctx, x0, y0, w, h, 36);
  ctx.fill();
  ctx.strokeStyle = C.rule;
  ctx.lineWidth = 2;
  ctx.stroke();

  const dir = d.read.dir;
  ctx.font = `500 38px ${BODY}`;
  ctx.fillStyle = C.ink2;
  ctx.fillText(`The Compass read on $${d.symbol}`, x0 + 56, y0 + 104);

  // Verdict block
  const vb = { x: x0 + 56, y: y0 + 150, w: w - 112, h: 300 };
  ctx.fillStyle = dir === "neutral" ? C.sheet : dirColor(dir);
  rr(ctx, vb.x, vb.y, vb.w, vb.h, 28);
  ctx.fill();
  if (dir === "neutral") { ctx.strokeStyle = C.rule; ctx.stroke(); }
  const word = `${d.read.strong && dir !== "neutral" ? "Strong " : ""}${DIR_WORD[dir]}`;
  const pop = 1 + 0.06 * (1 - ease(seg(t, T.cardTo, T.cardTo + 0.4)));
  ctx.save();
  ctx.translate(vb.x + vb.w / 2, vb.y + vb.h / 2);
  ctx.scale(pop, pop);
  ctx.textAlign = "center";
  ctx.fillStyle = dir === "neutral" ? C.ink : C.onColor;
  let size = 176;
  ctx.font = `800 ${size}px ${DISPLAY}`;
  while (ctx.measureText(word).width > vb.w - 80 && size > 80) { size -= 8; ctx.font = `800 ${size}px ${DISPLAY}`; }
  ctx.fillText(word, 0, size * 0.34);
  ctx.restore();
  ctx.textAlign = "left";

  // Score
  ctx.font = `600 40px ${BODY}`;
  ctx.fillStyle = C.ink;
  const sc = `${d.read.score >= 0 ? "+" : ""}${d.read.score.toFixed(2)}`;
  ctx.fillText(`Score ${sc}`, x0 + 56, y0 + 530);
  const sw = ctx.measureText(`Score ${sc}`).width;
  ctx.font = `500 34px ${BODY}`;
  ctx.fillStyle = C.ink3;
  ctx.fillText("on a scale from -1 to +1", x0 + 56 + sw + 18, y0 + 530);

  // Flip prices: where the read changes
  const flips = d.flips || [];
  let sumY = y0 + 614;
  if (flips.length) {
    let fx = x0 + 56;
    ctx.font = `600 32px ${BODY}`;
    for (const f of flips) {
      const label = `${f.side} ${fmtPrice(f.price)}: ${DIR_WORD[f.to]}`;
      const fw = ctx.measureText(label).width + 40;
      if (fx + fw > x0 + w - 56) break;
      ctx.fillStyle = dirSoft(f.to);
      rr(ctx, fx, y0 + 568, fw, 60, 30);
      ctx.fill();
      ctx.strokeStyle = C.rule;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = f.to === "neutral" ? C.ink2 : dirColor(f.to);
      ctx.fillText(label, fx + 20, y0 + 609);
      fx += fw + 14;
    }
    sumY = y0 + 700;
  }

  // Summary
  ctx.font = `400 38px ${BODY}`;
  ctx.fillStyle = C.ink;
  const lines = wrap(ctx, d.summary, w - 112, (d.risks.length ? 4 : 5) - (flips.length ? 1 : 0));
  lines.forEach((l, i) => ctx.fillText(l, x0 + 56, sumY + i * 56));

  // The four timeframes again, at the foot of the card
  const gap = 14;
  const cw = (w - 112 - gap * 3) / 4;
  const cy = y0 + h - (d.risks.length ? 250 : 190);
  TFS.forEach((tf, k) => chip(ctx, x0 + 56 + k * (cw + gap), cy, cw, 130, tf, d.read.tf[tf] ?? null));

  // Pool flags
  if (d.risks.length) {
    ctx.font = `600 34px ${BODY}`;
    ctx.fillStyle = C.sell;
    ctx.fillText(fitText(ctx, `Pool flags: ${d.risks.join(", ")}`, w - 112), x0 + 56, y0 + h - 60);
  }
}

export function drawFrame(ctx: CanvasRenderingContext2D, t: number, d: VideoData) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.textBaseline = "alphabetic";
  background(ctx);
  header(ctx, d, t);
  token(ctx, d, t);
  chart(ctx, d, t);
  chips(ctx, d, t);
  card(ctx, d, t);
  footer(ctx, d, t);
}

export async function loadFonts() {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all([
    `800 100px "Bricolage Grotesque"`, `700 40px "Bricolage Grotesque"`,
    `400 38px "IBM Plex Sans"`, `500 30px "IBM Plex Sans"`, `600 30px "IBM Plex Sans"`,
  ].map((f) => document.fonts.load(f).catch(() => null)));
}

const CODECS = ["avc1.640028", "avc1.4d0028", "avc1.42e028", "avc1.640032"];

export async function webCodecsCodec(): Promise<string | null> {
  if (typeof window === "undefined" || typeof (window as any).VideoEncoder === "undefined") return null;
  for (const codec of CODECS) {
    try {
      const s = await VideoEncoder.isConfigSupported({ codec, width: W, height: H, bitrate: 8_000_000, framerate: FPS });
      if (s.supported) return codec;
    } catch { /* try the next */ }
  }
  return null;
}

// Fast path: every frame drawn and encoded to H.264, packed into an MP4. Faster than real time.
export async function encodeMp4(canvas: HTMLCanvasElement, d: VideoData, codec: string, onProgress: (p: number) => void): Promise<Blob> {
  const ctx = canvas.getContext("2d")!;
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: "avc", width: W, height: H, frameRate: FPS },
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });
  let failure: unknown = null;
  const enc = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { failure = e; },
  });
  enc.configure({ codec, width: W, height: H, bitrate: 8_000_000, framerate: FPS, avc: { format: "avc" } });
  const dur = Math.round(1e6 / FPS);
  for (let i = 0; i < FRAMES; i++) {
    if (failure) throw failure;
    drawFrame(ctx, i / FPS, d);
    const frame = new VideoFrame(canvas, { timestamp: i * dur, duration: dur });
    enc.encode(frame, { keyFrame: i % (FPS * 2) === 0 });
    frame.close();
    while (enc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4));
    if (i % 6 === 0) { onProgress(i / FRAMES); await new Promise((r) => setTimeout(r, 0)); }
  }
  await enc.flush();
  enc.close();
  if (failure) throw failure;
  muxer.finalize();
  onProgress(1);
  return new Blob([muxer.target.buffer], { type: "video/mp4" });
}

// Fallback for browsers without WebCodecs: record the canvas while it plays, in real time.
export async function recordRealtime(canvas: HTMLCanvasElement, d: VideoData, onProgress: (p: number) => void): Promise<{ blob: Blob; ext: string }> {
  const ctx = canvas.getContext("2d")!;
  const types = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
  const mime = types.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m));
  if (!mime) throw new Error("This browser can't make videos. Try Chrome, Edge or Safari.");
  drawFrame(ctx, 0, d);
  const stream = canvas.captureStream(FPS);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const done = new Promise<void>((r) => { rec.onstop = () => r(); });
  rec.start(500);
  const t0 = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const t = (performance.now() - t0) / 1000;
      drawFrame(ctx, Math.min(t, SECONDS), d);
      onProgress(Math.min(1, t / SECONDS));
      if (t >= SECONDS) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  rec.stop();
  await done;
  stream.getTracks().forEach((tr) => tr.stop());
  const type = mime.split(";")[0];
  return { blob: new Blob(parts, { type }), ext: type === "video/mp4" ? "mp4" : "webm" };
}
