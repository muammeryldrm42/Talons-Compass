"use client";
import { useMemo, useState } from "react";

export interface TradeSum {
  trades: number; winRate: number | null; avgReturn: number | null; totalReturn: number;
  profitFactor: number | null; tStat: number | null; avgBarsHeld: number | null;
  exits: { tp: number; sl: number; timeout: number };
}
export interface PosSum {
  series: number; inMarket: number; beatHoldInMarket: number; medianReturn: number; medianHold: number; beatHold: number; profitable: number;
  sharpe: number; maxDrawdown: number; exposure: number;
}
export interface BtBlock extends TradeSum { is: TradeSum; oos: TradeSum; tokensWithTrades: number; tokensProfitable: number; position: PosSum | null }
export interface BtVariant { all: BtBlock; byTf: Record<string, BtBlock>; robust: boolean }
export interface BtStrategy extends BtVariant { id: string; name: string; category: string; categoryLabel: string; trend?: BtVariant; r1?: BtVariant; trendR1?: BtVariant }

type View = "trades" | "position";
type Key =
  | "name" | "trades" | "winRate" | "avgReturn" | "perToken" | "tStat" | "isAvg" | "oosAvg" | "tokens"
  | "pMedian" | "pProfit" | "pSharpe" | "pDD" | "pExposure";

const signed = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? "-" : `${v > 0 ? "+" : ""}${v.toFixed(d)}%`);
const tone = (v: number | null | undefined) => (v === null || v === undefined ? "" : v > 0 ? "up" : v < 0 ? "down" : "");

// Sum of all trade returns, averaged over the token and timeframe series the strategy traded
export const perToken = (b: BtBlock) => (b.tokensWithTrades ? b.totalReturn / b.tokensWithTrades : null);

function value(b: BtBlock, k: Key): number {
  const p = b.position;
  switch (k) {
    case "trades": return b.trades;
    case "perToken": return perToken(b) ?? -999;
    case "winRate": return b.winRate ?? -1;
    case "avgReturn": return b.avgReturn ?? -99;
    case "tStat": return b.tStat ?? -99;
    case "isAvg": return b.is.avgReturn ?? -99;
    case "oosAvg": return b.oos.avgReturn ?? -99;
    case "tokens": return b.tokensWithTrades ? b.tokensProfitable / b.tokensWithTrades : -1;
    // Strategies that sat in cash on most series sort below the ones that actually traded
    case "pMedian": return p ? (p.inMarket >= p.series / 2 ? p.medianReturn : -500 + p.medianReturn) : -999;
    case "pProfit": return p && p.inMarket ? p.profitable / p.series : -1;
    case "pSharpe": return p ? p.sharpe : -99;
    case "pDD": return p ? p.maxDrawdown : -999;
    case "pExposure": return p ? p.exposure : -1;
    default: return 0;
  }
}

export function BacktestTable({ strategies, timeframes }: { strategies: BtStrategy[]; timeframes: string[] }) {
  const [view, setView] = useState<View>("trades");
  // Data comes trend-filtered; default exit is the 1R target
  const [exit1R, setExit1R] = useState(true);
  const [tf, setTf] = useState("all");
  const [cat, setCat] = useState("all");
  const [minTrades, setMinTrades] = useState(25);
  const [robustOnly, setRobustOnly] = useState(false);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: Key; desc: boolean }>({ key: "perToken", desc: true });
  const [limit, setLimit] = useState(40);

  const cats = useMemo(() => {
    const m = new Map<string, string>();
    strategies.forEach((s) => m.set(s.category, s.categoryLabel));
    return Array.from(m.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [strategies]);

  const rows = useMemo(() => {
    const variant = (s: BtStrategy): BtVariant => {
      const base: BtVariant = s;
      if (!exit1R || view === "position") return base;
      const alt = s.r1;
      // Positions do not depend on the exit rule, so they come from the base variant
      return alt ? { ...alt, all: { ...alt.all, position: base.all.position } } : base;
    };
    const pick = (s: BtStrategy) => (tf === "all" ? variant(s).all : variant(s).byTf[tf]);
    const list = strategies
      .map((s) => ({ s, b: pick(s), robust: variant(s).robust }))
      .filter(({ s, b, robust }) => b && (view === "position" || b.trades >= minTrades) && (cat === "all" || s.category === cat)
        && (!robustOnly || robust) && (!q || s.name.toLowerCase().includes(q.toLowerCase())));
    return list.sort((a, b) => {
      const c = sort.key === "name" ? a.s.name.localeCompare(b.s.name) : value(a.b, sort.key) - value(b.b, sort.key);
      return sort.desc ? -c : c;
    });
  }, [strategies, tf, cat, minTrades, robustOnly, q, sort, view, exit1R]);

  const switchView = (v: View) => { setView(v); setSort({ key: v === "trades" ? "perToken" : "pMedian", desc: true }); setLimit(40); };

  const th = (key: Key, label: string, title?: string) => (
    <th title={title}>
      <button className="th-sort" onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== "name" }))}
        aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}>
        {label}{sort.key === key ? (sort.desc ? " ↓" : " ↑") : ""}
      </button>
    </th>
  );

  return (
    <div>
      <div className="bt-controls">
        <div className="seg" role="tablist" aria-label="Test">
          <button role="tab" aria-selected={view === "trades"} className={view === "trades" ? "on" : ""} onClick={() => switchView("trades")}>Trades</button>
          <button role="tab" aria-selected={view === "position"} className={view === "position" ? "on" : ""} onClick={() => switchView("position")}>Positions</button>
        </div>
        {view === "trades" && (
          <div className="seg" role="tablist" aria-label="Exit rule">
            <button role="tab" aria-selected={!exit1R} className={!exit1R ? "on" : ""} onClick={() => setExit1R(false)} title="Exit at the strategy's own first target">Strategy target</button>
            <button role="tab" aria-selected={exit1R} className={exit1R ? "on" : ""} onClick={() => setExit1R(true)} title="Exit at a target one stop-distance away (1:1)">1R target</button>
          </div>
        )}
        <div className="seg" role="tablist" aria-label="Timeframe">
          {["all", ...timeframes].map((t) => (
            <button key={t} role="tab" aria-selected={tf === t} className={tf === t ? "on" : ""} onClick={() => setTf(t)}>{t === "all" ? "All" : t}</button>
          ))}
        </div>
        <select className="bt-select" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Strategy family">
          <option value="all">All families</option>
          {cats.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        {view === "trades" && (
          <label className="bt-min">At least
            <select className="bt-select" value={minTrades} onChange={(e) => setMinTrades(Number(e.target.value))}>
              {[1, 10, 25, 50, 100, 250].map((n) => <option key={n} value={n}>{n}</option>)}
            </select> trades
          </label>
        )}
        <label className="bt-min"><input type="checkbox" checked={robustOnly} onChange={(e) => setRobustOnly(e.target.checked)} /> Robust only</label>
        <input className="bt-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a strategy" aria-label="Find a strategy" />
      </div>

      <div className="sheet">
        <table className="grid bt-grid">
          <thead>
            {view === "trades" ? (
              <tr>
                <th className="rank">#</th>
                {th("name", "Strategy")}
                <th>Family</th>
                {th("perToken", "Return per token", "Sum of all trade returns on one token and timeframe, averaged over the series the strategy traded")}
                {th("trades", "Trades")}
                {th("winRate", "Win rate")}
                {th("avgReturn", "Avg per trade")}
                {th("tStat", "t-stat", "Average return divided by its standard error. 2 or more means the result is unlikely to be luck.")}
                {th("isAvg", "First 70%", "Average per trade on the first 70% of each series")}
                {th("oosAvg", "Last 30%", "Average per trade on the last 30% of each series, data the result was not picked on")}
                {th("tokens", "Tokens in profit", "Token and timeframe series where the strategy's trades added up to a profit")}
              </tr>
            ) : (
              <tr>
                <th className="rank">#</th>
                {th("name", "Strategy")}
                <th>Family</th>
                {th("pMedian", "Median return")}
                {th("pProfit", "Series in profit", "Token and timeframe series where the strategy ended with a profit")}
                {th("pSharpe", "Sharpe")}
                {th("pDD", "Max drawdown")}
                {th("pExposure", "Time in market")}
              </tr>
            )}
          </thead>
          <tbody>
            {rows.slice(0, limit).map(({ s, b, robust }, i) => (
              <tr key={s.id}>
                <td className="rank faint">{i + 1}</td>
                <td style={{ fontWeight: 600 }}>
                  {s.name}{robust && <span className="badge robust" title="Passes every robustness check">Robust</span>}
                </td>
                <td className="muted">{s.categoryLabel}</td>
                {view === "trades" ? (
                  <>
                    <td className={tone(perToken(b))} style={{ fontWeight: 600 }}>{signed(perToken(b), 1)}</td>
                    <td>{b.trades.toLocaleString("en-US")}</td>
                    <td>{b.winRate === null ? "-" : `${b.winRate.toFixed(1)}%`}</td>
                    <td className={tone(b.avgReturn)}>{signed(b.avgReturn)}</td>
                    <td className={b.tStat !== null && b.tStat >= 2 ? "up" : b.tStat !== null && b.tStat <= -2 ? "down" : "muted"}>{b.tStat === null ? "-" : b.tStat.toFixed(2)}</td>
                    <td className={tone(b.is.avgReturn)}>{signed(b.is.avgReturn)}</td>
                    <td className={tone(b.oos.avgReturn)}>{b.oos.trades ? signed(b.oos.avgReturn) : "-"}</td>
                    <td>{b.tokensWithTrades ? `${b.tokensProfitable} of ${b.tokensWithTrades}` : "-"}</td>
                  </>
                ) : b.position ? (
                  <>
                    <td className={tone(b.position.medianReturn)}>{signed(b.position.medianReturn, 1)}</td>
                    <td>{b.position.inMarket ? `${b.position.profitable} of ${b.position.series}` : <span className="faint">rarely bought</span>}</td>
                    <td className={b.position.sharpe > 0 ? "up" : b.position.sharpe < 0 ? "down" : ""}>{b.position.sharpe.toFixed(2)}</td>
                    <td className="down">{b.position.maxDrawdown.toFixed(1)}%</td>
                    <td className="muted">{b.position.exposure.toFixed(0)}%</td>
                  </>
                ) : (
                  <td colSpan={5} className="faint">No data</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <div className="empty">No strategy matches these filters. Loosen them to see more.</div>}
      </div>
      <div className="bt-foot">
        <span className="faint">{rows.length} of {strategies.length} strategies match</span>
        {rows.length > limit && <button className="btn" onClick={() => setLimit((l) => l + 60)}>Show more</button>}
      </div>
    </div>
  );
}
