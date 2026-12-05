// Squarified treemap (Bruls, Huizing, van Wijk). Lays out values as rectangles
// whose areas are proportional to the values, keeping them close to square.
export interface Rect { x: number; y: number; w: number; h: number }
interface Node<T> { value: number; item: T; area: number }

function worst<T>(row: Node<T>[], side: number): number {
  if (!row.length) return Infinity;
  let s = 0, max = 0, min = Infinity;
  for (const n of row) { s += n.area; if (n.area > max) max = n.area; if (n.area < min) min = n.area; }
  const s2 = s * s, side2 = side * side;
  return Math.max((side2 * max) / s2, s2 / (side2 * min));
}

function layoutRow<T>(row: Node<T>[], r: Rect, out: (Rect & { item: T })[]): Rect {
  const s = row.reduce((a, n) => a + n.area, 0);
  if (r.w >= r.h) {
    const colW = s / r.h;
    let y = r.y;
    for (const n of row) { const h = n.area / colW; out.push({ x: r.x, y, w: colW, h, item: n.item }); y += h; }
    return { x: r.x + colW, y: r.y, w: r.w - colW, h: r.h };
  }
  const rowH = s / r.w;
  let x = r.x;
  for (const n of row) { const w = n.area / rowH; out.push({ x, y: r.y, w, h: rowH, item: n.item }); x += w; }
  return { x: r.x, y: r.y + rowH, w: r.w, h: r.h - rowH };
}

export function squarify<T>(items: { value: number; item: T }[], r: Rect): (Rect & { item: T })[] {
  const out: (Rect & { item: T })[] = [];
  const list = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  const total = list.reduce((a, i) => a + i.value, 0);
  if (!total || r.w <= 0 || r.h <= 0) return out;
  const scale = (r.w * r.h) / total;
  const nodes: Node<T>[] = list.map((i) => ({ ...i, area: i.value * scale }));
  let rect = { ...r };
  let row: Node<T>[] = [];
  let i = 0;
  while (i < nodes.length) {
    const side = Math.min(rect.w, rect.h);
    const n = nodes[i];
    if (!row.length || worst([...row, n], side) <= worst(row, side)) { row.push(n); i++; }
    else { rect = layoutRow(row, rect, out); row = []; }
  }
  if (row.length) layoutRow(row, rect, out);
  return out;
}

// Color helpers shared by the page and the PNG export
export function hexToRgb(h: string): [number, number, number] {
  const m = h.trim().replace("#", "");
  const v = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
  const n = parseInt(v.slice(0, 6), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [128, 128, 128];
}
export function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * k)) as [number, number, number];
}
export const rgb = (c: [number, number, number]) => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
export const luminance = (c: [number, number, number]) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
