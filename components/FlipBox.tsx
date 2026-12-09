"use client";
import { useEffect, useState } from "react";
import { fmtPrice } from "@/lib/format";
import type { FlipResult, FlipRow, Flip } from "@/lib/flip";

export type { FlipResult, FlipRow, Flip };

export const flipWord = (d: string) => (d === "bullish" ? "Buy" : d === "bearish" ? "Sell" : "Neutral");
const pctTxt = (p: number) => `${p >= 0 ? "+" : ""}${p.toFixed(Math.abs(p) < 1 ? 2 : 1)}%`;
export const flipAt = (f: Flip) => `${fmtPrice(f.price)} (${pctTxt(f.pct)})`;

// The prices at which the read changes, computed on the server and cached for 5 minutes
export function useFlip(pool: string | null | undefined, mint: string) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [data, setData] = useState<FlipResult | null>(null);
  useEffect(() => {
    if (!pool) return;
    let alive = true;
    setState("loading"); setData(null);
    fetch(`/api/flip?pool=${pool}&mint=${mint}`)
      .then(async (r) => { const d = await r.json(); if (!alive) return; if (r.ok) { setData(d); setState("ready"); } else setState("error"); })
      .catch(() => { if (alive) setState("error"); });
    return () => { alive = false; };
  }, [pool, mint]);
  return { state, data };
}

// One sentence for a row: where it stands and what moves it
export function flipSentence(r: FlipRow, range: number) {
  const now = flipWord(r.dir);
  const parts: string[] = [];
  parts.push(r.up ? `above ${flipAt(r.up)} it turns ${flipWord(r.up.to)}` : `it stays ${now} up to +${range}%`);
  parts.push(r.down ? `below ${flipAt(r.down)} it turns ${flipWord(r.down.to)}` : `it stays ${now} down to -${range}%`);
  let s = `${parts[0].charAt(0).toUpperCase()}${parts[0].slice(1)}; ${parts[1]}.`;
  if (r.buy && (!r.up || Math.abs(r.buy.price - r.up.price) / r.up.price > 0.001)) s += ` It needs ${flipAt(r.buy)} to turn Buy.`;
  if (r.sell && (!r.down || Math.abs(r.sell.price - r.down.price) / r.down.price > 0.001)) s += ` It turns Sell at ${flipAt(r.sell)}.`;
  return s;
}

function cell(f: Flip | null, extra: Flip | null, range: number, sign: 1 | -1) {
  if (!f) return <span className="faint">No change {sign > 0 ? "up to +" : "down to -"}{range}%</span>;
  const second = extra && Math.abs(extra.price - f.price) / f.price > 0.001 ? extra : null;
  return (
    <>
      <span className={f.to === "bullish" ? "up" : f.to === "bearish" ? "down" : ""}>{flipWord(f.to)}</span> at <span className="num">{flipAt(f)}</span>
      {second && <>, <span className={second.to === "bullish" ? "up" : "down"}>{flipWord(second.to)}</span> at <span className="num">{flipAt(second)}</span></>}
    </>
  );
}

export function FlipBox({ symbol, flip }: { symbol: string; flip: { state: string; data: FlipResult | null } }) {
  const { state, data } = flip;
  if (state === "error") return null;
  if (state === "loading" || !data) {
    return (
      <section className="flip-box" aria-label={`${symbol} flip prices`}>
        <h2>Flip prices</h2>
        <p className="muted loading">Running every strategy again at prices 30% above and below the current price</p>
      </section>
    );
  }
  const o = data.overall;
  if (!o.ok) return null;
  return (
    <section className="flip-box" aria-label={`${symbol} flip prices`}>
      <div className="flip-head">
        <h2>Flip prices</h2>
        <span className="faint">What the price has to do to change the read</span>
      </div>
      <p className="flip-lead">
        The overall read on {symbol} is <b className={o.dir === "bullish" ? "up" : o.dir === "bearish" ? "down" : ""}>{flipWord(o.dir)}</b> at{" "}
        <span className="num">{fmtPrice(o.price)}</span>. {flipSentence(o, data.range)}
      </p>
      <div className="table-wrap">
        <table className="grid flip-table">
          <thead>
            <tr><th>Timeframe</th><th>Now</th><th>If the price rises</th><th>If the price falls</th></tr>
          </thead>
          <tbody>
            {data.timeframes.map((r) => (
              <tr key={r.tf}>
                <td><b>{r.tf}</b></td>
                {r.ok ? (
                  <>
                    <td className={r.dir === "bullish" ? "up" : r.dir === "bearish" ? "down" : ""}>{flipWord(r.dir)}</td>
                    <td data-label="If the price rises">{cell(r.up, r.buy, data.range, 1)}</td>
                    <td data-label="If the price falls">{cell(r.down, r.sell, data.range, -1)}</td>
                  </>
                ) : (
                  <td colSpan={3} className="faint">Not enough candles to read yet</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="faint flip-note">
        Each price assumes the current candle closes there with the volume it has so far, and every strategy runs again at that price. Prices from{" "}
        {data.range}% below to {data.range}% above are tried. A new candle moves them, so they are worked out again every 5 minutes.
        {data.partial ? " This time some prices ran out of time and are missing." : ""}
      </p>
    </section>
  );
}
