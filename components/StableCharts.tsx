"use client";
import { useEffect, useRef } from "react";
import { createChart, ColorType, IChartApi, UTCTimestamp } from "lightweight-charts";

function colors() {
  const cs = getComputedStyle(document.documentElement);
  const v = (k: string, d: string) => cs.getPropertyValue(k).trim() || d;
  return { bg: v("--surface", "#fff"), text: v("--ink-2", "#4a5f73"), grid: v("--hover", "#eef2f5"), border: v("--rule", "#cfd8e0"), brass: v("--brass", "#a87a2a"), ink: v("--ink", "#142a3e"), buy: v("--buy", "#0c7f62"), sell: v("--sell", "#c03548") };
}
const usdShort = (n: number) => {
  const a = Math.abs(n), s = n < 0 ? "-" : "";
  if (a < 500) return "$0";
  return a >= 1e9 ? `${s}$${(a / 1e9).toFixed(1)}B` : a >= 1e6 ? `${s}$${(a / 1e6).toFixed(0)}M` : `${s}$${(a / 1e3).toFixed(0)}K`;
};
const toDays = (pts: [number, number][]) => {
  const m = new Map<number, number>();
  for (const [t, v] of pts) m.set(Math.floor(t / 1000 / 86400) * 86400, v);
  return Array.from(m.entries()).sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ time: t as UTCTimestamp, value: v }));
};

function useChart(el: React.RefObject<HTMLDivElement>, deps: unknown[], build: (chart: IChartApi, c: ReturnType<typeof colors>) => void, height: number, opts: { right?: boolean } = {}) {
  useEffect(() => {
    if (!el.current) return;
    let chart: IChartApi | null = null;
    const draw = () => {
      chart?.remove();
      const c = colors();
      chart = createChart(el.current!, {
        height, autoSize: true,
        layout: { background: { type: ColorType.Solid, color: c.bg }, textColor: c.text, fontFamily: "IBM Plex Sans, system-ui, sans-serif" },
        grid: { vertLines: { color: c.grid }, horzLines: { color: c.grid } },
        leftPriceScale: { visible: true, borderColor: c.border },
        rightPriceScale: { visible: !!opts.right, borderColor: c.border },
        timeScale: { borderColor: c.border },
        handleScroll: false, handleScale: false,
      });
      build(chart, c);
      chart.timeScale().fitContent();
    };
    draw();
    const mo = new MutationObserver(draw);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => { mo.disconnect(); chart?.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

// Stablecoin supply on Solana (area, left) against the SOL price (line, right)
export function SupplyChart({ supply, price, height = 300 }: { supply: [number, number][]; price: [number, number][]; height?: number }) {
  const el = useRef<HTMLDivElement>(null);
  useChart(el, [supply, price, height], (chart, c) => {
    const a = chart.addAreaSeries({ priceScaleId: "left", lineColor: c.ink, topColor: c.ink + "55", bottomColor: c.ink + "08", lineWidth: 2, title: "Stablecoins", priceFormat: { type: "custom", formatter: usdShort, minMove: 1 } });
    a.setData(toDays(supply));
    if (price.length) {
      const l = chart.addLineSeries({ priceScaleId: "right", color: c.brass, lineWidth: 2, title: "SOL", priceFormat: { type: "price", precision: 0, minMove: 1 } });
      l.setData(toDays(price));
    }
  }, height, { right: price.length > 0 });
  return <div ref={el} style={{ height }} />;
}

// Weekly net flows: green when supply on Solana grew, red when it shrank
export function FlowChart({ weekly, height = 200 }: { weekly: [number, number][]; height?: number }) {
  const el = useRef<HTMLDivElement>(null);
  useChart(el, [weekly, height], (chart, c) => {
    const h = chart.addHistogramSeries({ priceScaleId: "left", priceFormat: { type: "custom", formatter: usdShort, minMove: 1 } });
    h.setData(toDays(weekly).map((p) => ({ ...p, color: p.value >= 0 ? c.buy : c.sell })));
  }, height);
  return <div ref={el} style={{ height }} />;
}
