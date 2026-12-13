"use client";
import { useEffect, useRef, useState } from "react";
import { createChart, ColorType, IChartApi, ISeriesApi, IPriceLine, LineStyle, SeriesMarker, Time, UTCTimestamp } from "lightweight-charts";
import { findLevels, Level } from "@/lib/levels";

interface Candle { time: number; open: number; high: number; low: number; close: number; volume: number }
interface Marker { time: number; side: "buy" | "sell"; score: number }
interface NewsItem { title: string; url: string; source: string; postedAt: string }
interface NewsGroup { time: number; items: NewsItem[]; after24: number | null; since: number | null }

// Candles that make up 24 hours on each timeframe
const DAY_BARS: Record<string, number> = { "15m": 96, "1h": 24, "4h": 6, "1d": 1 };

// Puts each story on the candle it was published in, and measures the move that followed
function placeNews(news: NewsItem[], candles: Candle[], tf: string): { groups: NewsGroup[]; outside: number } {
  if (!candles.length) return { groups: [], outside: news.length };
  const step = candles.length > 1 ? candles[1].time - candles[0].time : 3600;
  const first = candles[0].time, last = candles[candles.length - 1].time + step;
  const by = new Map<number, NewsItem[]>();
  let outside = 0;
  for (const n of news) {
    const t = Math.floor(Date.parse(n.postedAt) / 1000);
    if (!Number.isFinite(t) || t < first || t >= last) { outside++; continue; }
    let lo = 0, hi = candles.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (candles[mid].time <= t) lo = mid; else hi = mid - 1; }
    const k = candles[lo].time;
    if (!by.has(k)) by.set(k, []);
    by.get(k)!.push(n);
  }
  const idx = new Map(candles.map((c, i) => [c.time, i]));
  const end = candles[candles.length - 1].close;
  const groups = [...by.entries()].sort((a, b) => a[0] - b[0]).map(([time, items]) => {
    const i = idx.get(time)!, base = candles[i].close;
    const j = i + (DAY_BARS[tf] || 24);
    return {
      time, items,
      after24: j < candles.length && base > 0 ? (candles[j].close / base - 1) * 100 : null,
      since: base > 0 ? (end / base - 1) * 100 : null,
    };
  });
  return { groups, outside };
}
const pctTxt = (n: number | null) => (n === null ? "not 24 hours yet" : `${n >= 0 ? "+" : ""}${n.toFixed(Math.abs(n) >= 100 ? 0 : 1)}%`);
const whenTxt = (t: number, tf: string) => new Date(t * 1000).toLocaleString("en-US", tf === "1d" ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

// Chart colors come from the page theme (light or dark)
function themeColors() {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    bg: v("--surface", "#ffffff"), text: v("--ink-2", "#4a5f73"), grid: v("--hover", "#eef2f5"),
    border: v("--rule", "#cfd8e0"), brass: v("--brass", "#a87a2a"), ink: v("--ink", "#142a3e"),
    up: v("--buy", "#0c7f62"), down: v("--sell", "#c03548"), sheet: v("--sheet", "#f6f8fa"),
  };
}

// Decimal places that keep tiny memecoin prices readable
function precisionFor(p: number) {
  if (!p || p >= 1) return 2;
  return Math.min(10, Math.max(4, -Math.floor(Math.log10(p)) + 3));
}

// Flip prices for the shown timeframe, from /api/flip (optional)
export interface ChartFlip { dir: string; up: { price: number; to: string } | null; down: { price: number; to: string } | null; buy: { price: number; to: string } | null; sell: { price: number; to: string } | null }

// Market cap view: the candles stay in price, and the axis, crosshair and line labels show price times supply
export interface ChartCap { label: "Market cap" | "FDV"; short: "MC" | "FDV"; factor: number }
const fmtCap = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(a >= 1e11 ? 0 : 2)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(a >= 1e8 ? 0 : 2)}M`;
  if (a >= 1e3) return `$${(v / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`;
  return `$${v.toFixed(0)}`;
};

export function PriceChart({ pool, mint, tf, symbol, height = 340, compact = false, flip = null, cap = null }: { pool: string; mint: string; tf: string; symbol: string; height?: number; compact?: boolean; flip?: ChartFlip | null; cap?: ChartCap | null }) {
  const [asCap, setAsCap] = useState(false);
  // Full screen: the browser's own full screen where it is offered, otherwise the chart covers the window
  // (iPhone Safari has no full screen for page elements). Esc or the same button leaves it.
  const root = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [cover, setCover] = useState(false);
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    if (!cover) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setCover(false); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("keydown", esc); document.body.style.overflow = prev; };
  }, [cover]);
  const toggleFull = () => {
    if (full) { document.exitFullscreen?.().catch(() => {}); return; }
    if (cover) { setCover(false); return; }
    const el = root.current;
    if (el && document.fullscreenEnabled && el.requestFullscreen) el.requestFullscreen().catch(() => setCover(true));
    else setCover(true);
  };
  const isFull = full || cover;
  const asCapRef = useRef(false);
  const capRef = useRef<ChartCap | null>(cap);
  capRef.current = cap;
  const box = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const dataRef = useRef<Candle[] | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const markersRef = useRef<Marker[] | null>(null);
  const [sig, setSig] = useState<{ state: "loading" | "ready" | "error"; count: number; bars?: number; rule?: { threshold: number; confirm: number } }>({ state: "loading", count: 0 });
  const [state, setState] = useState<"loading" | "ready" | "empty" | "error">("loading");
  const [msg, setMsg] = useState("");
  const [levels, setLevels] = useState<Level[]>([]);
  const [showLevels, setShowLevels] = useState(false); // off until the user turns them on
  const linesRef = useRef<IPriceLine[]>([]);
  const flipLinesRef = useRef<IPriceLine[]>([]);
  const flipRef = useRef<ChartFlip | null>(flip);
  const [showFlip, setShowFlip] = useState(true);
  const showFlipRef = useRef(true);
  const showRef = useRef(false);
  const [news, setNews] = useState<NewsItem[] | null>(null);
  const [placed, setPlaced] = useState<{ groups: NewsGroup[]; outside: number }>({ groups: [], outside: 0 });
  const [showNews, setShowNews] = useState(true);
  const groupsRef = useRef<Map<number, NewsGroup>>(new Map());
  const showNewsRef = useRef(true);
  const [tip, setTip] = useState<{ x: number; y: number; g: NewsGroup } | null>(null);

  useEffect(() => {
    let alive = true;
    setState("loading");
    (async () => {
      try {
        const r = await fetch(`/api/candles?pool=${pool}&mint=${mint}&tf=${tf}`);
        const d = await r.json();
        if (!alive) return;
        if (!r.ok) { setState("error"); setMsg(d.error || "request failed"); return; }
        const candles: Candle[] = d.candles || [];
        if (candles.length < 2) { setState("empty"); return; }
        dataRef.current = candles;
        const lv = findLevels(candles);
        setLevels(lv ? lv.levels : []);
        draw(candles);
        setState("ready");
      } catch {
        if (alive) { setState("error"); setMsg("network error"); }
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, mint, tf]);

  useEffect(() => () => { chartRef.current?.remove(); chartRef.current = null; }, []);

  // Past Compass reads for this timeframe, computed on the server and cached, so everyone sees the same arrows
  useEffect(() => {
    let alive = true;
    markersRef.current = null;
    setSig({ state: "loading", count: 0 });
    (async () => {
      try {
        const r = await fetch(`/api/signals?pool=${pool}&mint=${mint}&tf=${tf}`);
        const d = await r.json();
        if (!alive) return;
        if (!r.ok) { setSig({ state: "error", count: 0 }); return; }
        markersRef.current = d.markers || [];
        applyMarkers();
        setSig({ state: "ready", count: (d.markers || []).length, bars: d.bars, rule: d.rule });
      } catch {
        if (alive) setSig({ state: "error", count: 0 });
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, mint, tf]);

  // CoinGecko news about this token, placed on the candles they came out in
  useEffect(() => {
    if (compact) return;
    let alive = true;
    fetch(`/api/insights?mint=${mint}`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!alive) return;
      const items: NewsItem[] = ((d?.news || []) as any[])
        .filter((n) => n.type !== "guide" && n.title && n.url && n.postedAt)
        .map((n) => ({ title: n.title, url: n.url, source: n.source || "", postedAt: n.postedAt }));
      setNews(items);
    }).catch(() => alive && setNews([]));
    return () => { alive = false; };
  }, [mint, compact]);

  function placeAll() {
    const data = dataRef.current;
    if (!news || !data?.length) { groupsRef.current = new Map(); setPlaced({ groups: [], outside: 0 }); return; }
    const p = placeNews(news, data, tf);
    groupsRef.current = new Map(p.groups.map((g) => [g.time, g]));
    setPlaced(p);
    applyMarkers();
  }
  useEffect(() => { placeAll(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [news, state, tf]);
  useEffect(() => { showNewsRef.current = showNews; setTip(null); applyMarkers(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [showNews]);

  function applyMarkers() {
    const series = seriesRef.current, list = markersRef.current || [], data = dataRef.current;
    if (!series || !data?.length) return;
    const c = themeColors();
    const shown = new Set(data.map((d) => d.time));
    const newsMarks: SeriesMarker<Time>[] = showNewsRef.current
      ? [...groupsRef.current.values()].map((g) => ({ time: g.time as UTCTimestamp, position: "aboveBar", color: c.brass, shape: "circle", text: "" }))
      : [];
    const ms: SeriesMarker<Time>[] = list
      .filter((m) => shown.has(m.time))
      .map((m) => m.side === "buy"
        ? { time: m.time as UTCTimestamp, position: "belowBar", color: c.up, shape: "arrowUp", text: compact ? "" : "Buy" }
        : { time: m.time as UTCTimestamp, position: "aboveBar", color: c.down, shape: "arrowDown", text: compact ? "" : "Sell" });
    // Markers must be in time order
    series.setMarkers([...ms, ...newsMarks].sort((a, b) => (a.time as number) - (b.time as number)));
  }

  // Redraw with the new colors when the theme changes
  useEffect(() => {
    const obs = new MutationObserver(() => { if (dataRef.current) draw(dataRef.current); });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tf]);

  function draw(candles: Candle[]) {
    if (!box.current) return;
    chartRef.current?.remove();
    const c = themeColors();
    const chart = createChart(box.current, {
      layout: { background: { type: ColorType.Solid, color: c.bg }, textColor: c.text, fontFamily: "IBM Plex Sans, sans-serif", fontSize: 12 },
      grid: { vertLines: { color: c.grid }, horzLines: { color: c.grid } },
      rightPriceScale: { borderColor: c.border },
      // fixLeftEdge: no empty space before the first candle, as on exchange charts
      timeScale: { borderColor: c.border, timeVisible: tf !== "1d", secondsVisible: false, fixLeftEdge: true, rightOffset: 4 },
      crosshair: { vertLine: { color: c.brass, labelBackgroundColor: c.ink }, horzLine: { color: c.brass, labelBackgroundColor: c.ink } },
      autoSize: true,
    });
    const precision = precisionFor(candles[candles.length - 1].close);
    const price = chart.addCandlestickSeries({
      upColor: c.up, downColor: c.down, borderUpColor: c.up, borderDownColor: c.down,
      wickUpColor: c.up, wickDownColor: c.down,
      priceFormat: priceFormatFor(precision),
    });
    price.setData(candles.map((c) => ({ time: c.time as UTCTimestamp, open: c.open, high: c.high, low: c.low, close: c.close })));
    // Candles keep to the area above the volume bars, so the two never overlap
    price.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.22 } });
    seriesRef.current = price;
    // Volume bars sit at the foot without a label or line of their own on the price axis
    const vol = chart.addHistogramSeries({ priceFormat: { type: "volume" }, priceScaleId: "", lastValueVisible: false, priceLineVisible: false });
    vol.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    vol.setData(candles.map((c) => ({ time: c.time as UTCTimestamp, value: c.volume, color: c.close >= c.open ? "rgba(12,127,98,0.28)" : "rgba(192,53,72,0.28)" })));
    chartRef.current = chart;
    frameView();
    chart.subscribeCrosshairMove((param) => {
      const g = param.time !== undefined ? groupsRef.current.get(param.time as number) : undefined;
      if (!g || !param.point || !showNewsRef.current) { setTip(null); return; }
      setTip({ x: param.point.x, y: param.point.y, g });
    });
    linesRef.current = [];
    applyMarkers();
    applyLevels();
    applyFlips();
  }

  // Prices below zero only exist in the axis padding under a small-cap chart; they are left blank
  function priceFormatFor(precision: number) {
    const k = capRef.current;
    return asCapRef.current && k
      ? { type: "custom" as const, formatter: (p: number) => (p < 0 ? "" : fmtCap(p * k.factor)), minMove: Math.pow(10, -precision) }
      : { type: "custom" as const, formatter: (p: number) => (p < 0 ? "" : p.toFixed(precision)), minMove: Math.pow(10, -precision) };
  }

  // The latest candles at a readable width, about one per 7 pixels, the way exchange charts open.
  // A shorter history fills the whole width with wider candles, so there is never an empty side
  function frameView() {
    const chart = chartRef.current, d = dataRef.current, el = box.current;
    if (!chart || !d?.length || !el) return;
    const fit = Math.max(30, Math.round(el.clientWidth / 7));
    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, d.length - fit), to: d.length - 1 + 4 });
  }

  // Entering or leaving full screen changes the width: frame the latest candles again once the new size is in
  useEffect(() => {
    let a = 0, b = 0;
    a = requestAnimationFrame(() => { b = requestAnimationFrame(() => frameView()); });
    return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFull]);

  useEffect(() => {
    asCapRef.current = asCap && !!cap;
    const d = dataRef.current;
    if (seriesRef.current && d?.length) seriesRef.current.applyOptions({ priceFormat: priceFormatFor(precisionFor(d[d.length - 1].close)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asCap, cap?.factor]);

  // Support and resistance as dashed price lines
  function applyLevels() {
    const series = seriesRef.current, data = dataRef.current;
    if (!series || !data?.length) return;
    for (const l of linesRef.current) { try { series.removePriceLine(l); } catch { /* chart was redrawn */ } }
    linesRef.current = [];
    if (!showRef.current) return;
    const lv = findLevels(data);
    if (!lv) return;
    const c = themeColors();
    // Number each side from the price outward: R1 and S1 are the nearest
    const near = (k: Level["kind"]) => lv.levels.filter((x) => x.kind === k).sort((x, y) => Math.abs(x.distancePct) - Math.abs(y.distancePct));
    const rank = new Map<Level, string>();
    near("resistance").forEach((x, i) => rank.set(x, `R${i + 1}`));
    near("support").forEach((x, i) => rank.set(x, `S${i + 1}`));
    for (const l of lv.levels) {
      const name = rank.get(l) || "";
      linesRef.current.push(series.createPriceLine({
        price: l.price, color: l.kind === "support" ? c.up : c.down, lineWidth: 1,
        lineStyle: l.edge ? LineStyle.SparseDotted : LineStyle.Dashed, axisLabelVisible: true,
        title: l.edge ? `${name} range ${l.kind === "support" ? "low" : "high"}` : `${name} ${l.touches}x`,
      }));
    }
  }

  useEffect(() => { showRef.current = showLevels; applyLevels(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [showLevels]);

  // Flip prices as solid lines: beyond each one the read changes
  function applyFlips() {
    const series = seriesRef.current;
    if (!series) return;
    for (const l of flipLinesRef.current) { try { series.removePriceLine(l); } catch { /* chart was redrawn */ } }
    flipLinesRef.current = [];
    const f = flipRef.current;
    if (!f || !showFlipRef.current) return;
    const c = themeColors();
    const word = (d: string) => (d === "bullish" ? "Buy" : d === "bearish" ? "Sell" : "Neutral");
    const color = (d: string) => (d === "bullish" ? c.up : d === "bearish" ? c.down : "#8597a8");
    const lines: { price: number; to: string; side: string }[] = [];
    if (f.up) lines.push({ ...f.up, side: "Above" });
    if (f.down) lines.push({ ...f.down, side: "Below" });
    if (f.buy && !lines.some((x) => Math.abs(x.price - f.buy!.price) / x.price < 0.001)) lines.push({ ...f.buy, side: "Above" });
    if (f.sell && !lines.some((x) => Math.abs(x.price - f.sell!.price) / x.price < 0.001)) lines.push({ ...f.sell, side: "Below" });
    for (const l of lines) {
      flipLinesRef.current.push(series.createPriceLine({
        price: l.price, color: color(l.to), lineWidth: 2, lineStyle: LineStyle.Solid, axisLabelVisible: true,
        title: `${l.side}: ${word(l.to)}`,
      }));
    }
  }

  useEffect(() => { flipRef.current = flip; applyFlips(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [flip]);
  useEffect(() => { showFlipRef.current = showFlip; applyFlips(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [showFlip]);

  return (
    <div ref={root} className={`chart ${compact ? "chart-compact" : ""} ${isFull ? "chart-full" : ""}`}>
      <div className="chart-head">
        <span><b>{symbol}</b> {asCap && cap ? `${cap.label === "FDV" ? "FDV" : "market cap"} in USD` : "in USD"}, {tf} candles</span>
        {cap && (
          <button className={`btn lv-toggle ${asCap ? "lv-on" : ""}`} aria-pressed={asCap} onClick={() => setAsCap((v) => !v)}
            title={asCap ? "Show the price" : cap.label === "FDV" ? "Show the fully diluted value: price times total supply" : "Show the market cap: price times circulating supply"}>
            {cap.short}
          </button>
        )}
        {levels.length > 0 && (
          <button className={`btn lv-toggle ${showLevels ? "lv-on" : ""}`} aria-pressed={showLevels} onClick={() => setShowLevels((v) => !v)}>
            Support and resistance
          </button>
        )}
        {flip && (flip.up || flip.down) && (
          <button className={`btn lv-toggle ${showFlip ? "lv-on" : ""}`} aria-pressed={showFlip} onClick={() => setShowFlip((v) => !v)}>
            Flip prices
          </button>
        )}
        {!compact && placed.groups.length > 0 && (
          <button className={`btn lv-toggle ${showNews ? "lv-on" : ""}`} aria-pressed={showNews} onClick={() => setShowNews((v) => !v)}>
            News ({placed.groups.reduce((a, g) => a + g.items.length, 0)})
          </button>
        )}
        <span className="chart-tail">
        <span className="attr">Data by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a></span>
        <button className="btn chart-fs" onClick={toggleFull} aria-pressed={isFull} aria-label={isFull ? "Exit full screen" : "Full screen chart"} title={isFull ? "Exit full screen (Esc)" : "Full screen"}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            {isFull
              ? <><path d="M6.5 9.5 2 14" /><path d="M2 10.5V14h3.5" /><path d="M9.5 6.5 14 2" /><path d="M14 5.5V2h-3.5" /></>
              : <><path d="M9.5 6.5 14 2" /><path d="M10.5 2H14v3.5" /><path d="M6.5 9.5 2 14" /><path d="M5.5 14H2v-3.5" /></>}
          </svg>
        </button>
        </span>
      </div>
      <div className="chart-body" style={isFull ? undefined : { height }}>
        <div ref={box} className="chart-canvas" style={{ visibility: state === "ready" ? "visible" : "hidden" }} />
        {state !== "ready" && (
          <div className="chart-overlay">
            {state === "loading" && <span className="loading">Loading {tf} candles</span>}
            {state === "empty" && <span>No {tf} candles for this pool yet.</span>}
            {state === "error" && <span>Couldn&apos;t load the chart: {msg}.</span>}
          </div>
        )}
        {tip && (
          <div className="news-tip" role="tooltip" style={{ left: Math.min(Math.max(8, tip.x - 150), (box.current?.clientWidth || 600) - 308), top: Math.max(8, tip.y - 20) }}>
            <span className="faint">{whenTxt(tip.g.time, tf)}</span>
            {tip.g.items.slice(0, 3).map((n) => <b key={n.url}>{n.title}{n.source ? <span className="faint"> · {n.source}</span> : null}</b>)}
            {tip.g.items.length > 3 && <span className="faint">and {tip.g.items.length - 3} more</span>}
            <span className="news-move">Next 24h <em className={(tip.g.after24 ?? 0) >= 0 ? "up" : "down"}>{pctTxt(tip.g.after24)}</em> · Since then <em className={(tip.g.since ?? 0) >= 0 ? "up" : "down"}>{pctTxt(tip.g.since)}</em></span>
          </div>
        )}
      </div>
      {!compact && <div className="chart-legend">
        <span className="up">▲ Buy</span> <span className="down">▼ Sell</span>{" "}
        {showFlip && flip && (flip.up || flip.down) && <><span>Solid lines: flip prices, where the {tf} read changes</span>{" "}</>}
        {showNews && placed.groups.length > 0 && <><span className="news-dot">● News, hover or tap for the story</span>{" "}</>}
        {sig.state === "loading" && <span className="loading">Reading past signals for {tf}</span>}
        {sig.state === "ready" && (
          <span>
            Where the {tf} Compass read changed side over the last {sig.bars || ""} candles{sig.count === 0 ? " (none in this window)" : ` (${sig.count})`}.
            {sig.rule && ` A change counts when the read stays at ${sig.rule.threshold >= 0 ? "±" : ""}${sig.rule.threshold.toFixed(2)} or beyond on the new side for ${sig.rule.confirm} candles in a row.`}
          </span>
        )}
        {sig.state === "error" && <span>Past signals couldn&apos;t load right now.</span>}
      </div>}
      {!compact && showNews && state === "ready" && (placed.groups.length > 0 || placed.outside > 0) && (
        <div className="news-list">
          {placed.groups.length > 0 && <b>News on this chart, and what the price did next</b>}
          <ul>
            {[...placed.groups].reverse().flatMap((g) => g.items.map((n) => (
              <li key={n.url}>
                <span className="faint num">{whenTxt(g.time, tf)}</span>
                <a href={n.url} target="_blank" rel="noopener noreferrer">{n.title}</a>
                <span className="num">24h after <em className={(g.after24 ?? 0) >= 0 ? "up" : "down"}>{pctTxt(g.after24)}</em></span>
              </li>
            ))).slice(0, 8)}
          </ul>
          {placed.outside > 0 && (
            <span className="faint">{placed.outside} older {placed.outside === 1 ? "story is" : "stories are"} from before this {tf} chart{tf !== "1d" ? "; the 1d chart reaches further back" : ""}.</span>
          )}
        </div>
      )}
      {!compact && showLevels && state === "ready" && <LevelsSummary levels={levels} tf={tf} precision={precisionFor(dataRef.current?.[dataRef.current.length - 1]?.close || 1)} />}
    </div>
  );
}

// One line under the chart: where the price sits between its nearest levels
function LevelsSummary({ levels, tf, precision }: { levels: Level[]; tf: string; precision: number }) {
  if (!levels.length) return <div className="lv-sum faint">No price level repeats on the {tf} chart yet.</div>;
  const f = (n: number) => `$${n.toFixed(precision)}`;
  const sup = levels.filter((l) => l.kind === "support");
  const res = levels.filter((l) => l.kind === "resistance").sort((a, b) => a.price - b.price);
  const s1 = sup[0], r1 = res[0];
  const sTxt = s1 ? (s1.edge ? `no support repeats below the price, the range low is ${f(s1.price)} (${s1.distancePct.toFixed(1)}%)` : `support ${f(s1.price)} (${s1.distancePct.toFixed(1)}%)`) : "no support below the price";
  const rTxt = r1 ? (r1.edge ? `no resistance repeats above the price, the range high is ${f(r1.price)} (+${r1.distancePct.toFixed(1)}%)` : `resistance ${f(r1.price)} (+${r1.distancePct.toFixed(1)}%)`) : "no resistance above the price";
  const both = s1 && r1 && !s1.edge && !r1.edge;
  const lead = both ? `Price sits between ${sTxt} and ${rTxt}.` : `${rTxt.charAt(0).toUpperCase() + rTxt.slice(1)}; ${sTxt}.`;
  return (
    <div className="lv-sum">
      <span>{lead}</span>
      <span className="lv-list">
        {[...res].reverse().map((l, i) => <span key={`r${i}`} className="down">R{res.length - i} {f(l.price)} {l.edge ? "(range high)" : `(${l.touches} touches)`}</span>)}
        {sup.map((l, i) => <span key={`s${i}`} className="up">S{i + 1} {f(l.price)} {l.edge ? "(range low)" : `(${l.touches} touches)`}</span>)}
      </span>
      <span className="faint">Levels are prices where the {tf} chart turned at least twice. They describe the past, not a forecast.</span>
    </div>
  );
}
