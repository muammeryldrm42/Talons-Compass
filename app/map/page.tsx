"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Token, WSOL, fmtUsd, fmtPct } from "@/lib/format";
import { CapValue } from "@/components/CapValue";
import { SECTORS } from "@/lib/sectors";
import { squarify, Rect, hexToRgb, mix, rgb, luminance } from "@/lib/treemap";
import { CompassDial } from "@/components/Compass";
import { DirResult, CALL } from "@/components/Reads";

type ColorBy = "read" | "change";
type SizeBy = "volume" | "liquidity" | "equal";
interface Tile { t: Token; r: DirResult | null }
interface Group { id: string; label: string; tiles: Tile[] }

const isRead = (r: any): r is DirResult => !!r && !r.error && r.overall?.tfAvailable > 0;
const GROUP_HEAD = 20;
const TOP_ID = "majors";

function sizeOf(t: Token, by: SizeBy): number {
  if (by === "equal") return 1;
  const v = by === "volume" ? t.volume24h : t.liquidity;
  return Math.sqrt(Math.max(0, v || 0));
}

function palette() {
  const cs = getComputedStyle(document.documentElement);
  const v = (k: string, d: string) => (cs.getPropertyValue(k).trim() || d);
  return {
    buy: hexToRgb(v("--buy", "#0c7f62")),
    sell: hexToRgb(v("--sell", "#c03548")),
    base: hexToRgb(v("--unread", "#d9e1e8")),
    paper: hexToRgb(v("--paper", "#e8edf1")),
    ink: hexToRgb(v("--ink", "#142a3e")),
    sheet: hexToRgb(v("--sheet", "#f6f8fa")),
  };
}
type Palette = ReturnType<typeof palette>;

// Score -1..+1 (read) or 24h change (saturates at +-10%) to a fill color
function fill(tile: Tile, by: ColorBy, p: Palette): [number, number, number] {
  let x: number | null;
  if (by === "read") x = tile.r ? tile.r.overall.score : null;
  else x = Number.isFinite(tile.t.change24h) ? Math.max(-1, Math.min(1, tile.t.change24h / 10)) : null;
  if (x === null) return p.base;
  const a = Math.abs(x);
  // Read: inside the +-0.15 Neutral band stays pale, Buy and Sell start clearly colored
  const t = by === "read"
    ? (a < 0.15 ? (a / 0.15) * 0.14 : 0.38 + 0.62 * Math.min(1, (a - 0.15) / 0.45))
    : 0.1 + 0.9 * Math.min(1, a / 0.6);
  return mix(p.base, x >= 0 ? p.buy : p.sell, t);
}

function layout(groups: Group[], size: SizeBy, W: number, H: number) {
  const g = squarify(groups.map((gr) => ({ value: gr.tiles.reduce((a, x) => a + sizeOf(x.t, size), 0), item: gr })), { x: 0, y: 0, w: W, h: H });
  const tiles: (Rect & { item: Tile; group: string })[] = [];
  for (const gr of g) {
    const inner = { x: gr.x + 1, y: gr.y + GROUP_HEAD, w: gr.w - 2, h: gr.h - GROUP_HEAD - 1 };
    for (const t of squarify(gr.item.tiles.map((x) => ({ value: sizeOf(x.t, size), item: x })), inner)) tiles.push({ ...t, group: gr.item.id });
  }
  return { groups: g, tiles };
}

export default function MapPage() {
  const router = useRouter();
  const [groups, setGroups] = useState<Group[]>([]);
  const [pending, setPending] = useState(SECTORS.length + 2);
  const [failed, setFailed] = useState<string[]>([]);
  const [missingKey, setMissingKey] = useState(false);
  const [colorBy, setColorBy] = useState<ColorBy>("read");
  const [sizeBy, setSizeBy] = useState<SizeBy>("volume");
  const [hover, setHover] = useState<{ tile: Tile; x: number; y: number } | null>(null);
  const [W, setW] = useState(1100);
  const [pal, setPal] = useState<Palette | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const H = W < 640 ? 620 : Math.round(Math.min(700, Math.max(520, W * 0.58)));

  // Raw results per source, merged into groups below
  const raw = useRef<Record<string, { tokens: Token[]; reads: Record<string, any> }>>({});

  useEffect(() => {
    document.title = "Solana map | Talons Compass";
    let alive = true;
    const rebuild = () => {
      const seen = new Set<string>();
      const out: Group[] = [];
      const take = (id: string, label: string) => {
        const src = raw.current[id];
        if (!src) return;
        const tiles: Tile[] = [];
        for (const t of src.tokens) {
          const k = t.mint || t.address;
          if (seen.has(k)) continue;
          seen.add(k);
          const r = src.reads[t.address];
          tiles.push({ t, r: isRead(r) ? r : null });
        }
        if (tiles.length) out.push({ id, label, tiles });
      };
      // SOL and the top volume list first, so majors land in one group
      const sol = raw.current.sol;
      const top = raw.current.top;
      if (sol || top) {
        raw.current[TOP_ID] = { tokens: [...(sol?.tokens || []), ...(top?.tokens || []).filter((t) => !SECTORS.some((s) => raw.current[s.id]?.tokens.some((x) => (x.mint || x.address) === (t.mint || t.address))))], reads: { ...(sol?.reads || {}), ...(top?.reads || {}) } };
      }
      take(TOP_ID, "SOL and top volume");
      for (const s of SECTORS) take(s.id, s.label);
      setGroups(out);
    };
    const done = (id: string, ok: boolean, label: string, mk?: boolean) => {
      if (!alive) return;
      if (!ok) setFailed((f) => [...f, label]);
      if (mk) setMissingKey(true);
      setPending((p) => p - 1);
      rebuild();
    };

    (async () => {
      try {
        const r = await fetch(`/api/universe?mint=${WSOL}`);
        const d = await r.json();
        const t: Token | undefined = d.tokens?.[0];
        if (!r.ok || !t) return done("sol", false, "SOL", d.missingKey);
        const sol = { ...t, mint: WSOL, symbol: "SOL", name: "Solana" };
        const rr = await fetch(`/api/direction?pool=${sol.address}&mint=${WSOL}`);
        const dd = await rr.json();
        raw.current.sol = { tokens: [sol], reads: rr.ok ? { [sol.address]: dd } : {} };
        done("sol", true, "SOL");
      } catch { done("sol", false, "SOL"); }
    })();
    const sources: { id: string; url: string; label: string }[] = [
      { id: "top", url: "/api/scan?list=top&limit=20", label: "Top volume" },
      ...SECTORS.map((s) => ({ id: s.id, url: `/api/scan?sector=${s.id}`, label: s.label })),
    ];
    for (const s of sources) {
      (async () => {
        try {
          const r = await fetch(s.url);
          const d = await r.json();
          if (!r.ok) return done(s.id, false, s.label, d.missingKey);
          raw.current[s.id] = { tokens: d.tokens || [], reads: d.reads || {} };
          done(s.id, true, s.label);
        } catch { done(s.id, false, s.label); }
      })();
    }
    return () => { alive = false; };
  }, []);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(300, Math.floor(el.clientWidth))));
    ro.observe(el);
    setW(Math.max(300, Math.floor(el.clientWidth)));
    return () => ro.disconnect();
  }, []);

  // Colors follow the theme
  useEffect(() => {
    setPal(palette());
    const mo = new MutationObserver(() => setPal(palette()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);

  const lay = useMemo(() => layout(groups, sizeBy, W, H), [groups, sizeBy, W, H]);

  // Volume-weighted market read
  const all = groups.flatMap((g) => g.tiles);
  const withRead = all.filter((x) => x.r);
  const vol = (x: Tile) => Math.max(0, x.t.volume24h || 0);
  const totalVol = withRead.reduce((a, x) => a + vol(x), 0);
  const share = (d: string) => (totalVol ? (withRead.filter((x) => x.r!.overall.dir === d).reduce((a, x) => a + vol(x), 0) / totalVol) * 100 : 0);
  const score = totalVol ? withRead.reduce((a, x) => a + x.r!.overall.score * vol(x), 0) / totalVol : 0;
  const buy = share("bullish"), sell = share("bearish"), neu = share("neutral");
  const headline = !withRead.length
    ? (pending ? "Mapping Solana" : "The map couldn't be read")
    : buy >= sell + 10 ? `${Math.round(buy)}% of Solana volume sits in Buy reads`
    : sell >= buy + 10 ? `${Math.round(sell)}% of Solana volume sits in Sell reads`
    : "Solana volume is split between Buy and Sell";

  const exportPng = () => {
    if (!pal) return;
    const scale = 2, pad = 28, head = 96, foot = 36;
    const cw = W + pad * 2, ch = H + head + foot + pad;
    const c = document.createElement("canvas");
    c.width = cw * scale; c.height = ch * scale;
    const g = c.getContext("2d")!;
    g.scale(scale, scale);
    g.fillStyle = rgb(pal.paper); g.fillRect(0, 0, cw, ch);
    g.fillStyle = rgb(pal.ink);
    g.font = "800 26px 'Bricolage Grotesque', system-ui, sans-serif";
    g.fillText(headline, pad, pad + 26);
    g.font = "500 14px 'IBM Plex Sans', system-ui, sans-serif";
    g.globalAlpha = 0.7;
    g.fillText(`Box size: ${sizeBy === "equal" ? "equal" : sizeBy === "volume" ? "24h DEX volume" : "liquidity"}. Color: ${colorBy === "read" ? "Compass read (Buy green, Sell red)" : "24h change"}. ${new Date().toUTCString().slice(0, 22)} UTC`, pad, pad + 50);
    g.globalAlpha = 1;
    const ox = pad, oy = head + 8;
    for (const gr of lay.groups) {
      g.fillStyle = rgb(pal.sheet); g.fillRect(ox + gr.x, oy + gr.y, gr.w, gr.h);
      g.fillStyle = rgb(pal.ink); g.font = "600 12px 'IBM Plex Sans', system-ui, sans-serif";
      g.fillText(gr.item.label, ox + gr.x + 6, oy + gr.y + 14);
    }
    for (const t of lay.tiles) {
      const col = fill(t.item, colorBy, pal);
      g.fillStyle = rgb(col); g.fillRect(ox + t.x + 1, oy + t.y + 1, Math.max(0, t.w - 2), Math.max(0, t.h - 2));
      if (t.w > 38 && t.h > 22) {
        g.save();
        g.beginPath(); g.rect(ox + t.x + 1, oy + t.y + 1, Math.max(0, t.w - 2), Math.max(0, t.h - 2)); g.clip();
        g.fillStyle = luminance(col) > 0.6 ? rgb(pal.ink) : "#ffffff";
        const fs = Math.max(10, Math.min(22, Math.min(t.w / 5, t.h / 3)));
        g.font = `700 ${fs}px 'IBM Plex Sans', system-ui, sans-serif`;
        g.textAlign = "center";
        g.fillText(t.item.t.symbol.slice(0, 10), ox + t.x + t.w / 2, oy + t.y + t.h / 2 + (t.h > 44 && t.w > 72 ? -2 : fs / 3));
        if (t.h > 44 && t.w > 72) {
          g.font = `500 ${Math.max(9, fs * 0.6)}px 'IBM Plex Sans', system-ui, sans-serif`;
          g.fillText(sub(t.item, colorBy), ox + t.x + t.w / 2, oy + t.y + t.h / 2 + fs * 0.85);
        }
        g.textAlign = "left";
        g.restore();
      }
    }
    g.fillStyle = rgb(pal.ink); g.font = "500 13px 'IBM Plex Sans', system-ui, sans-serif";
    g.fillText("Data by CoinGecko API", pad, ch - 16);
    g.textAlign = "right"; g.fillText("Talons Compass  talons-compass.vercel.app/map", cw - pad, ch - 16);
    const a = document.createElement("a");
    a.download = `solana-map-${new Date().toISOString().slice(0, 10)}.png`;
    a.href = c.toDataURL("image/png");
    a.click();
  };

  return (
    <>
      <section className="hero">
        <CompassDial score={score} active={withRead.length > 0} />
        <div>
          <h1>{headline}</h1>
          <p>
            The largest Solana tokens, grouped by sector. Each box is sized by its 24 hour DEX volume and colored by its Compass read, so you can see at a
            glance where the money is and which way the strategies lean.
          </p>
          {withRead.length > 0 && (
            <div className="tally num">
              <span className="up"><b>{Math.round(buy)}%</b> of volume in Buy</span>
              <span className="down"><b>{Math.round(sell)}%</b> in Sell</span>
              <span className="muted"><b>{Math.round(neu)}%</b> Neutral</span>
              <span className="faint">{all.length} tokens{pending ? `, ${pending} groups still reading` : ""}</span>
            </div>
          )}
        </div>
      </section>

      {missingKey && <div className="banner" role="alert">The CoinGecko API key is missing. Add COINGECKO_API_KEY to the server environment and redeploy.</div>}
      {!pending && failed.length > 0 && !missingKey && <div className="banner">Couldn&apos;t read {failed.join(", ")} right now. The rest of the map is shown.</div>}

      <div className="map-controls">
        <div className="seg" role="group" aria-label="Color by">
          <button className={colorBy === "read" ? "on" : ""} onClick={() => setColorBy("read")}>Color: Compass read</button>
          <button className={colorBy === "change" ? "on" : ""} onClick={() => setColorBy("change")}>Color: 24h change</button>
        </div>
        <div className="seg" role="group" aria-label="Size by">
          <button className={sizeBy === "volume" ? "on" : ""} onClick={() => setSizeBy("volume")}>Size: volume</button>
          <button className={sizeBy === "liquidity" ? "on" : ""} onClick={() => setSizeBy("liquidity")}>Liquidity</button>
          <button className={sizeBy === "equal" ? "on" : ""} onClick={() => setSizeBy("equal")}>Equal</button>
        </div>
        <button className="btn map-dl" onClick={exportPng} disabled={!lay.tiles.length}>Download image</button>
      </div>

      <div className="map-legend" aria-hidden="true">
        <span>{colorBy === "read" ? "Sell" : "-10%"}</span>
        <i className="map-grad" />
        <span>{colorBy === "read" ? "Buy" : "+10%"}</span>
        <span className="faint">{sizeBy === "equal" ? "Equal boxes" : `Box area grows with the square root of ${sizeBy === "volume" ? "24h volume" : "liquidity"}, so smaller tokens stay visible`}</span>
      </div>

      <div className="map" ref={box} style={{ height: H }} onMouseLeave={() => setHover(null)}>
        {!lay.tiles.length && <div className="map-empty faint loading">{pending ? "Reading every sector" : "Nothing to map right now"}</div>}
        {pal && lay.groups.map((g) => (
          <div key={g.item.id} className="map-group" style={{ left: g.x, top: g.y, width: g.w, height: g.h }}>
            <span className="map-glabel">{g.item.label}</span>
          </div>
        ))}
        {pal && lay.tiles.map((t) => {
          const col = fill(t.item, colorBy, pal);
          const light = luminance(col) > 0.6;
          const big = t.w > 38 && t.h > 22;
          const fs = Math.max(10, Math.min(22, Math.min(t.w / 5, t.h / 3)));
          return (
            <button key={t.item.t.address} className="map-tile"
              style={{ left: t.x, top: t.y, width: t.w, height: t.h, background: rgb(col), color: light ? rgb(pal.ink) : "#fff" }}
              onClick={() => router.push(`/token/${t.item.t.mint || t.item.t.address}`)}
              onMouseMove={(e) => { const r = box.current!.getBoundingClientRect(); setHover({ tile: t.item, x: e.clientX - r.left, y: e.clientY - r.top }); }}
              onFocus={() => setHover({ tile: t.item, x: t.x + t.w / 2, y: t.y + t.h / 2 })}
              onBlur={() => setHover(null)}
              aria-label={`${t.item.t.symbol}: ${t.item.r ? CALL[t.item.r.overall.dir].label : "no read"}, 24h ${fmtPct(t.item.t.change24h)}`}>
              {big && (
                <>
                  <span className="map-sym" style={{ fontSize: fs }}>{t.item.t.symbol}</span>
                  {t.h > 44 && t.w > 72 && <span className="map-sub" style={{ fontSize: Math.max(10, fs * 0.6) }}>{sub(t.item, colorBy)}</span>}
                </>
              )}
            </button>
          );
        })}
        {hover && (
          <div className="map-tip" style={{ left: Math.min(hover.x + 14, W - 230), top: Math.min(hover.y + 14, H - 130) }}>
            <b>{hover.tile.t.symbol}</b> <span className="faint">{hover.tile.t.stockName || hover.tile.t.name}</span>
            <div>{hover.tile.r ? <span style={{ color: CALL[hover.tile.r.overall.dir].color, fontWeight: 600 }}>{hover.tile.r.overall.strong ? `Strong ${CALL[hover.tile.r.overall.dir].label.toLowerCase()}` : CALL[hover.tile.r.overall.dir].label} {hover.tile.r.overall.score >= 0 ? "+" : ""}{hover.tile.r.overall.score.toFixed(2)}</span> : <span className="faint">No read</span>}</div>
            <div className="num">MC <CapValue t={hover.tile.t} /> <span className={hover.tile.t.change24h >= 0 ? "up" : "down"}>{fmtPct(hover.tile.t.change24h)}</span></div>
            <div className="faint num">Volume {fmtUsd(hover.tile.t.volume24h)}, liquidity {fmtUsd(hover.tile.t.liquidity)}</div>
          </div>
        )}
      </div>
      <p className="faint map-note">Volume and liquidity are for each token&apos;s deepest Solana pool. Gray boxes have no read yet. Click a box to open the token.</p>
    </>
  );
}

function sub(tile: Tile, by: ColorBy): string {
  if (by === "change") return fmtPct(tile.t.change24h);
  if (!tile.r) return "no read";
  const o = tile.r.overall;
  return `${CALL[o.dir].label} ${o.score >= 0 ? "+" : ""}${o.score.toFixed(2)}`;
}
