"use client";
import { useEffect, useRef } from "react";
import { createChart, ColorType, IChartApi, UTCTimestamp } from "lightweight-charts";

function colors() {
  const cs = getComputedStyle(document.documentElement);
  const v = (k: string, d: string) => cs.getPropertyValue(k).trim() || d;
  return { bg: v("--surface", "#fff"), text: v("--ink-2", "#4a5f73"), grid: v("--hover", "#eef2f5"), border: v("--rule", "#cfd8e0"), brass: v("--brass", "#a87a2a"), ink: v("--ink", "#142a3e") };
}

const fmtSol = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(0)}K` : n.toFixed(0));

// SOL held by public companies (area, left scale) against the SOL price (line, right scale)
export function TreasuryChart({ holdings, price, height = 320 }: { holdings: [number, number][]; price: [number, number][]; height?: number }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current || !holdings.length) return;
    let chart: IChartApi | null = null;
    const draw = () => {
      chart?.remove();
      const c = colors();
      chart = createChart(el.current!, {
        height, autoSize: true,
        layout: { background: { type: ColorType.Solid, color: c.bg }, textColor: c.text, fontFamily: "IBM Plex Sans, system-ui, sans-serif" },
        grid: { vertLines: { color: c.grid }, horzLines: { color: c.grid } },
        leftPriceScale: { visible: true, borderColor: c.border },
        rightPriceScale: { visible: price.length > 0, borderColor: c.border },
        timeScale: { borderColor: c.border },
        handleScroll: false, handleScale: false,
      });
      const area = chart.addAreaSeries({
        priceScaleId: "left", lineColor: c.ink, topColor: c.ink + "55", bottomColor: c.ink + "08", lineWidth: 2,
        priceFormat: { type: "custom", formatter: fmtSol, minMove: 1 }, title: "SOL held",
      });
      const dedupe = (pts: [number, number][]) => {
        const m = new Map<number, number>();
        for (const [t, v] of pts) m.set(Math.floor(t / 1000 / 86400) * 86400, v);
        return Array.from(m.entries()).sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ time: t as UTCTimestamp, value: v }));
      };
      area.setData(dedupe(holdings));
      if (price.length) {
        const first = holdings[0]?.[0] ?? 0;
        const line = chart.addLineSeries({ priceScaleId: "right", color: c.brass, lineWidth: 2, title: "SOL price", priceFormat: { type: "price", precision: 0, minMove: 1 } });
        line.setData(dedupe(price.filter((p) => p[0] >= first - 86400000)));
      }
      chart.timeScale().fitContent();
    };
    draw();
    const mo = new MutationObserver(draw);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => { mo.disconnect(); chart?.remove(); };
  }, [holdings, price, height]);
  return <div ref={el} className="tr-chart" style={{ height }} />;
}
