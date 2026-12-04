"use client";
import { useEffect, useRef, useState } from "react";
import { createChart, ColorType, IChartApi, ISeriesApi, SeriesMarker, Time, UTCTimestamp } from "lightweight-charts";

interface Candle { time: number; open: number; high: number; low: number; close: number; volume: number }
interface Marker { time: number; side: "buy" | "sell"; score: number }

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

export function PriceChart({ pool, mint, tf, symbol, height = 340 }: { pool: string; mint: string; tf: string; symbol: string; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const dataRef = useRef<Candle[] | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const markersRef = useRef<Marker[] | null>(null);
  const [sig, setSig] = useState<{ state: "loading" | "ready" | "error"; count: number; bars?: number; rule?: { threshold: number; confirm: number } }>({ state: "loading", count: 0 });
  const [state, setState] = useState<"loading" | "ready" | "empty" | "error">("loading");
  const [msg, setMsg] = useState("");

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

  function applyMarkers() {
    const series = seriesRef.current, list = markersRef.current, data = dataRef.current;
    if (!series || !list || !data?.length) return;
    const c = themeColors();
    const shown = new Set(data.map((d) => d.time));
    const ms: SeriesMarker<Time>[] = list
      .filter((m) => shown.has(m.time))
      .map((m) => m.side === "buy"
        ? { time: m.time as UTCTimestamp, position: "belowBar", color: c.up, shape: "arrowUp", text: "Buy" }
        : { time: m.time as UTCTimestamp, position: "aboveBar", color: c.down, shape: "arrowDown", text: "Sell" });
    series.setMarkers(ms);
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
      timeScale: { borderColor: c.border, timeVisible: tf !== "1d", secondsVisible: false },
      crosshair: { vertLine: { color: c.brass, labelBackgroundColor: c.ink }, horzLine: { color: c.brass, labelBackgroundColor: c.ink } },
      autoSize: true,
    });
    const precision = precisionFor(candles[candles.length - 1].close);
    const price = chart.addCandlestickSeries({
      upColor: c.up, downColor: c.down, borderUpColor: c.up, borderDownColor: c.down,
      wickUpColor: c.up, wickDownColor: c.down,
      priceFormat: { type: "price", precision, minMove: Math.pow(10, -precision) },
    });
    price.setData(candles.map((c) => ({ time: c.time as UTCTimestamp, open: c.open, high: c.high, low: c.low, close: c.close })));
    seriesRef.current = price;
    const vol = chart.addHistogramSeries({ priceFormat: { type: "volume" }, priceScaleId: "" });
    vol.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    vol.setData(candles.map((c) => ({ time: c.time as UTCTimestamp, value: c.volume, color: c.close >= c.open ? "rgba(12,127,98,0.28)" : "rgba(192,53,72,0.28)" })));
    chart.timeScale().fitContent();
    chartRef.current = chart;
    applyMarkers();
  }

  return (
    <div className="chart">
      <div className="chart-head">
        <span><b>{symbol}</b> in USD, {tf} candles</span>
        <span className="attr">Data by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Coingecko API</a></span>
      </div>
      <div className="chart-body" style={{ height }}>
        <div ref={box} className="chart-canvas" style={{ visibility: state === "ready" ? "visible" : "hidden" }} />
        {state !== "ready" && (
          <div className="chart-overlay">
            {state === "loading" && <span className="loading">Loading {tf} candles</span>}
            {state === "empty" && <span>No {tf} candles for this pool yet.</span>}
            {state === "error" && <span>Couldn&apos;t load the chart: {msg}.</span>}
          </div>
        )}
      </div>
      <div className="chart-legend">
        <span className="up">▲ Buy</span> <span className="down">▼ Sell</span>{" "}
        {sig.state === "loading" && <span className="loading">Reading past signals for {tf}</span>}
        {sig.state === "ready" && (
          <span>
            Where the {tf} Compass read changed side over the last {sig.bars || ""} candles{sig.count === 0 ? " (none in this window)" : ` (${sig.count})`}.
            {sig.rule && ` A change counts when the read stays at ${sig.rule.threshold >= 0 ? "±" : ""}${sig.rule.threshold.toFixed(2)} or beyond on the new side for ${sig.rule.confirm} candles in a row.`}
          </span>
        )}
        {sig.state === "error" && <span>Past signals couldn&apos;t load right now.</span>}
      </div>
    </div>
  );
}
