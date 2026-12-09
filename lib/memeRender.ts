// Draws a meme from /api/memes on a 1080 by 1080 canvas. Browser only.
import type { Meme, Side, Tone } from "@/lib/memes";

export const SIZE = 1080;
const C = {
  paper: "#e8edf1", sheet: "#f6f8fa", surface: "#ffffff", ink: "#142a3e", ink2: "#4a5f73", ink3: "#8597a8", rule: "#cfd8e0",
  brass: "#a87a2a", buy: "#0c7f62", buySoft: "#d4ece4", sell: "#c03548", sellSoft: "#f6dde0", neutral: "#6b7c8c", white: "#ffffff",
};
const DISPLAY = '"Bricolage Grotesque", system-ui, sans-serif';
const BODY = '"IBM Plex Sans", system-ui, sans-serif';

const fg = (t: Tone) => (t === "buy" ? C.buy : t === "sell" ? C.sell : t === "neutral" ? C.neutral : C.ink);
const soft = (t: Tone) => (t === "buy" ? C.buySoft : t === "sell" ? C.sellSoft : C.sheet);

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxW && line) { lines.push(line); line = w; } else line = next;
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

// Largest font size (down to min) at which the text fits in maxLines lines
function fitWrap(ctx: CanvasRenderingContext2D, text: string, weight: number, family: string, start: number, min: number, maxW: number, maxLines: number) {
  let size = start;
  for (; size > min; size -= 4) {
    ctx.font = `${weight} ${size}px ${family}`;
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let line = "";
    let fits = true;
    for (const w of words) {
      if (ctx.measureText(w).width > maxW) { fits = false; break; }
      const next = line ? `${line} ${w}` : w;
      if (ctx.measureText(next).width > maxW && line) { lines.push(line); line = w; } else line = next;
    }
    if (line) lines.push(line);
    if (fits && lines.length <= maxLines) return { size, lines };
  }
  ctx.font = `${weight} ${min}px ${family}`;
  return { size: min, lines: wrap(ctx, text, maxW, maxLines) };
}

function fitOne(ctx: CanvasRenderingContext2D, text: string, weight: number, family: string, start: number, maxW: number) {
  let size = start;
  ctx.font = `${weight} ${size}px ${family}`;
  while (ctx.measureText(text).width > maxW && size > 24) { size -= 4; ctx.font = `${weight} ${size}px ${family}`; }
  return size;
}

function glyph(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, accent: string) {
  ctx.lineWidth = 3;
  ctx.strokeStyle = color;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = accent;
  ctx.beginPath(); ctx.moveTo(cx, cy - r + 5); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx - 6, cy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(cx, cy + r - 5); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx - 6, cy); ctx.closePath(); ctx.fill();
}

function footer(ctx: CanvasRenderingContext2D, dark: boolean, host: string) {
  const ink = dark ? C.white : C.ink;
  const ink3 = dark ? "rgba(255,255,255,0.75)" : C.ink3;
  ctx.fillStyle = dark ? "rgba(255,255,255,0.28)" : C.rule;
  ctx.fillRect(60, SIZE - 96, SIZE - 120, 2);
  glyph(ctx, 82, SIZE - 50, 20, ink, dark ? C.white : C.brass);
  ctx.textAlign = "left";
  ctx.fillStyle = ink;
  ctx.font = `700 30px ${DISPLAY}`;
  ctx.fillText("Talons Compass", 114, SIZE - 39);
  ctx.textAlign = "right";
  ctx.fillStyle = ink3;
  ctx.font = `500 24px ${BODY}`;
  ctx.fillText(`Data by CoinGecko API, ${host}`, SIZE - 60, SIZE - 41);
  ctx.textAlign = "left";
}

function bg(ctx: CanvasRenderingContext2D, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, SIZE, SIZE);
}

function title(ctx: CanvasRenderingContext2D, text: string, y: number, color = C.ink) {
  const { size, lines } = fitWrap(ctx, text, 800, DISPLAY, 72, 44, SIZE - 140, 2);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  lines.forEach((l, i) => ctx.fillText(l, SIZE / 2, y + i * size * 1.08));
  ctx.textAlign = "left";
  return y + (lines.length - 1) * size * 1.08;
}

function panel(ctx: CanvasRenderingContext2D, s: Side, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = soft(s.tone);
  rr(ctx, x, y, w, h, 28);
  ctx.fill();
  ctx.strokeStyle = C.rule;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "center";
  const lab = fitWrap(ctx, s.label, 500, BODY, 38, 26, w - 60, 2);
  ctx.fillStyle = C.ink2;
  lab.lines.forEach((l, i) => ctx.fillText(l, x + w / 2, y + 74 + i * lab.size * 1.2));
  // Leave room for the "vs" badge between the panels
  const size = fitOne(ctx, s.big, 800, DISPLAY, 168, w - 140);
  ctx.fillStyle = fg(s.tone);
  ctx.fillText(s.big, x + w / 2, y + h / 2 + size * 0.36 + 20);
  if (s.sub) {
    ctx.font = `500 34px ${BODY}`;
    ctx.fillStyle = C.ink3;
    ctx.fillText(s.sub, x + w / 2, y + h - 50);
  }
  ctx.textAlign = "left";
}

function line(ctx: CanvasRenderingContext2D, pts: number[], x: number, y: number, w: number, h: number, color: string) {
  const lo = Math.min(...pts), hi = Math.max(...pts);
  const span = hi - lo || 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = 7;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  pts.forEach((p, i) => {
    const px = x + (i / (pts.length - 1)) * w;
    const py = y + h - ((p - lo) / span) * h;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
}

export function drawMeme(ctx: CanvasRenderingContext2D, m: Meme, variant: number, host: string) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.textBaseline = "alphabetic";
  ctx.globalAlpha = 1;
  const cap: any = m.captions[variant % m.captions.length];

  if (m.template === "nobody") {
    bg(ctx, C.surface);
    ctx.textAlign = "left";
    let y = 190;
    const a = fitWrap(ctx, cap.a, 500, BODY, 54, 36, SIZE - 160, 2);
    ctx.fillStyle = C.ink2;
    a.lines.forEach((l, i) => ctx.fillText(l, 80, y + i * a.size * 1.2));
    y += a.lines.length * a.size * 1.2 + 70;
    const b = fitWrap(ctx, cap.b, 800, DISPLAY, 66, 44, SIZE - 160, 2);
    ctx.fillStyle = C.ink;
    b.lines.forEach((l, i) => ctx.fillText(l, 80, y + i * b.size * 1.1));
    y += b.lines.length * b.size * 1.1 + 40;
    ctx.fillStyle = C.brass;
    ctx.fillRect(80, y - 10, 10, 260);
    const c = fitWrap(ctx, cap.c, 800, DISPLAY, 104, 56, SIZE - 210, 3);
    ctx.fillStyle = C.ink;
    c.lines.forEach((l, i) => ctx.fillText(l, 120, y + c.size * 0.8 + i * c.size * 1.05));
    ctx.font = `400 32px ${BODY}`;
    ctx.fillStyle = C.ink2;
    wrap(ctx, m.stat, SIZE - 160, 3).forEach((l, i) => ctx.fillText(l, 80, 830 + i * 44));
    footer(ctx, false, host);
    return;
  }

  if (m.template === "versus") {
    bg(ctx, C.paper);
    title(ctx, cap.title, 150);
    const w = (SIZE - 120 - 40) / 2;
    panel(ctx, m.left, 60, 250, w, 620);
    panel(ctx, m.right, 60 + w + 40, 250, w, 620);
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.arc(SIZE / 2, 560, 52, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.white;
    ctx.font = `800 44px ${DISPLAY}`;
    ctx.textAlign = "center";
    ctx.fillText("vs", SIZE / 2, 574);
    ctx.textAlign = "left";
    footer(ctx, false, host);
    return;
  }

  if (m.template === "bignum") {
    bg(ctx, m.tone === "buy" ? C.buy : m.tone === "sell" ? C.sell : C.ink);
    ctx.textAlign = "center";
    const top = fitWrap(ctx, cap.top, 700, DISPLAY, 62, 40, SIZE - 160, 3);
    ctx.fillStyle = C.white;
    top.lines.forEach((l, i) => ctx.fillText(l, SIZE / 2, 170 + i * top.size * 1.12));
    const size = fitOne(ctx, m.big, 800, DISPLAY, 330, SIZE - 120);
    ctx.fillText(m.big, SIZE / 2, 560 + size * 0.36);
    const bot = fitWrap(ctx, cap.bottom, 600, BODY, 50, 34, SIZE - 160, 2);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    bot.lines.forEach((l, i) => ctx.fillText(l, SIZE / 2, 830 + i * bot.size * 1.2));
    ctx.textAlign = "left";
    footer(ctx, true, host);
    return;
  }

  if (m.template === "expect") {
    bg(ctx, C.paper);
    title(ctx, cap.top, 140);
    const w = (SIZE - 120 - 30) / 2, y = 250, h = 610;
    // Expectation: an illustration, labelled as one
    ctx.fillStyle = C.surface;
    rr(ctx, 60, y, w, h, 28); ctx.fill(); ctx.strokeStyle = C.rule; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = C.surface;
    rr(ctx, 60 + w + 30, y, w, h, 28); ctx.fill(); ctx.stroke();
    ctx.textAlign = "center";
    ctx.font = `800 46px ${DISPLAY}`;
    ctx.fillStyle = C.ink;
    ctx.fillText("Expectation", 60 + w / 2, y + 76);
    ctx.fillText("Reality", 60 + w + 30 + w / 2, y + 76);
    const dream = Array.from({ length: 30 }, (_, i) => Math.pow(1.13, i) + (i % 3 === 0 ? 0.4 : 0));
    line(ctx, dream, 100, y + 130, w - 80, 330, C.buy);
    line(ctx, m.closes, 60 + w + 30 + 40, y + 130, w - 80, 330, m.change < 0 ? C.sell : C.buy);
    ctx.font = `800 64px ${DISPLAY}`;
    ctx.fillStyle = C.buy;
    ctx.fillText("To the moon", 60 + w / 2, y + h - 60);
    ctx.fillStyle = m.change < 0 ? C.sell : C.buy;
    ctx.fillText(`${m.change >= 0 ? "+" : ""}${m.change.toFixed(0)}% in 24h`, 60 + w + 30 + w / 2, y + h - 60);
    ctx.font = `500 24px ${BODY}`;
    ctx.fillStyle = C.ink3;
    ctx.fillText("Drawn", 60 + w / 2, y + h - 22);
    ctx.fillText(`$${m.symbol}, real 1h closes`, 60 + w + 30 + w / 2, y + h - 22);
    ctx.textAlign = "left";
    footer(ctx, false, host);
    return;
  }

  if (m.template === "stack") {
    bg(ctx, C.paper);
    title(ctx, cap.title, 150);
    const rows = m.rows.slice(0, 2);
    rows.forEach((r, i) => {
      const y = 270 + i * 310;
      ctx.fillStyle = soft(r.tone);
      rr(ctx, 60, y, SIZE - 120, 280, 28); ctx.fill();
      ctx.strokeStyle = C.rule; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = `500 42px ${BODY}`;
      ctx.fillStyle = C.ink2;
      ctx.fillText(r.label, 110, y + 120);
      if (r.sub) { ctx.font = `500 32px ${BODY}`; ctx.fillStyle = C.ink3; ctx.fillText(r.sub, 110, y + 176); }
      const size = fitOne(ctx, r.big, 800, DISPLAY, 150, 560);
      ctx.fillStyle = fg(r.tone);
      ctx.textAlign = "right";
      ctx.fillText(r.big, SIZE - 110, y + 140 + size * 0.36);
      ctx.textAlign = "left";
      // Arrow between the rows
      if (i === 0 && rows.length > 1) {
        ctx.fillStyle = C.ink;
        ctx.beginPath(); ctx.moveTo(SIZE / 2 - 26, y + 286); ctx.lineTo(SIZE / 2 + 26, y + 286); ctx.lineTo(SIZE / 2, y + 316); ctx.closePath(); ctx.fill();
      }
    });
    footer(ctx, false, host);
    return;
  }

  if (m.template === "tier") {
    bg(ctx, C.paper);
    const end = title(ctx, cap.title, 130);
    const colors: Record<string, string> = { S: C.buy, A: "#4f9f84", B: C.neutral, C: "#d9737f", F: C.sell };
    const gap = 14, top = end + 50;
    const h = Math.min(136, (SIZE - 120 - top - gap * 4) / 5);
    m.tiers.forEach((t, i) => {
      const y = top + i * (h + gap);
      ctx.fillStyle = colors[t.tier] || C.ink;
      rr(ctx, 60, y, 140, h, 20); ctx.fill();
      ctx.fillStyle = C.white;
      ctx.font = `800 84px ${DISPLAY}`;
      ctx.textAlign = "center";
      ctx.font = `800 ${Math.round(h * 0.6)}px ${DISPLAY}`;
      ctx.fillText(t.tier, 130, y + h / 2 + h * 0.21);
      ctx.textAlign = "left";
      ctx.fillStyle = C.surface;
      rr(ctx, 214, y, SIZE - 274, h, 20); ctx.fill();
      ctx.strokeStyle = C.rule; ctx.lineWidth = 2; ctx.stroke();
      let x = 240;
      ctx.font = `700 40px ${DISPLAY}`;
      for (const it of t.items) {
        const tw = ctx.measureText(it).width + 44;
        if (x + tw > SIZE - 80) break;
        ctx.fillStyle = C.sheet;
        rr(ctx, x, y + (h - 68) / 2, tw, 68, 34); ctx.fill();
        ctx.strokeStyle = C.rule; ctx.stroke();
        ctx.fillStyle = C.ink;
        ctx.fillText(it, x + 22, y + h / 2 + 14);
        x += tw + 14;
      }
      if (!t.items.length) {
        ctx.font = `500 30px ${BODY}`;
        ctx.fillStyle = C.ink3;
        ctx.fillText("Empty today", 240, y + h / 2 + 10);
      }
    });
    footer(ctx, false, host);
  }
}

export async function loadMemeFonts() {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all([
    `800 100px "Bricolage Grotesque"`, `700 40px "Bricolage Grotesque"`,
    `400 32px "IBM Plex Sans"`, `500 30px "IBM Plex Sans"`, `600 30px "IBM Plex Sans"`,
  ].map((f) => document.fonts.load(f).catch(() => null)));
}
