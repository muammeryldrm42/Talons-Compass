"use client";
import { useEffect, useMemo, useState } from "react";
import { fmtUsd } from "@/lib/format";
import type { StableRow } from "@/lib/stables";
import { SupplyChart, FlowChart } from "@/components/StableCharts";

interface Totals { onSolana: number; d1: number; d7: number; d30: number; rank: number | null; shareOfAll: number | null; above: string | null }
type SortKey = "onSolana" | "d1" | "d7" | "d30" | "solanaShare";

const flow = (n: number | null) => (n === null ? "-" : `${n >= 0 ? "+" : "-"}${fmtUsd(Math.abs(n))}`);
const cls = (n: number | null) => (n === null || Math.abs(n) < 1 ? "faint" : n > 0 ? "up" : "down");
const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

export default function StablecoinsPage() {
  const [data, setData] = useState<{ rows: StableRow[]; totals: Totals } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [hist, setHist] = useState<{ supply: [number, number][]; weekly: [number, number][]; price: [number, number][] } | null>(null);
  const [histState, setHistState] = useState<"loading" | "ready" | "error">("loading");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "onSolana", desc: true });
  const [all, setAll] = useState(false);

  useEffect(() => {
    document.title = "Stablecoin flows | Talons Compass";
    fetch("/api/stables").then(async (r) => {
      const d = await r.json();
      if (!r.ok) { setError(`Couldn't load stablecoin data: ${d.error || "request failed"}.`); setState("error"); return; }
      setData(d); setState("ready");
    }).catch(() => { setError("Couldn't reach the server. Check your connection and reload."); setState("error"); });
    fetch("/api/stables?view=history").then(async (r) => { const d = await r.json(); if (r.ok && d.supply?.length) { setHist(d); setHistState("ready"); } else setHistState("error"); }).catch(() => setHistState("error"));
  }, []);

  const rows = useMemo(() => {
    if (!data) return [];
    return [...data.rows].sort((a, b) => {
      const x = a[sort.key] as number | null, y = b[sort.key] as number | null;
      if (x === null && y === null) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      return sort.desc ? y - x : x - y;
    });
  }, [data, sort]);

  const T = data?.totals;
  const movers = data ? [...data.rows].filter((r) => r.d7 !== null).sort((a, b) => Math.abs(b.d7!) - Math.abs(a.d7!)).slice(0, 3) : [];
  const headline = !T ? "Stablecoins on Solana"
    : Math.abs(T.d7) < 1e6 ? "Stablecoin supply on Solana held flat this week"
    : T.d7 > 0 ? `${fmtUsd(T.d7)} of stablecoins came into Solana this week` : `${fmtUsd(-T.d7)} of stablecoins left Solana this week`;
  const peg = (r: StableRow) => (r.price === null || r.pegType !== "peggedUSD" ? null : (r.price - 1) * 100);
  const shown = all ? rows : rows.slice(0, 15);

  const th = (key: SortKey, label: string, c = "") => (
    <th className={c}>
      <button className="th-sort" aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"} onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : true }))}>
        {label}{sort.key === key ? (sort.desc ? " ↓" : " ↑") : ""}
      </button>
    </th>
  );

  return (
    <>
      <section className="tr-head">
        <h1>{headline}</h1>
        <p>
          Stablecoins are the cash of onchain markets: when they flow into Solana there is fresh money ready to buy, when they leave it is
          being pulled out. Supply per coin, day, week and month flows, and where Solana stands among all chains.
        </p>
        {T && (
          <div className="tr-stats num">
            <div><span>On Solana</span><b>{fmtUsd(T.onSolana)}</b></div>
            <div><span>24 hours</span><b className={cls(T.d1)}>{flow(T.d1)}</b></div>
            <div><span>7 days</span><b className={cls(T.d7)}>{flow(T.d7)}</b></div>
            <div><span>30 days</span><b className={cls(T.d30)}>{flow(T.d30)}</b></div>
            {T.rank && <div><span>Rank among chains</span><b>{ord(T.rank)}{T.above ? <span className="faint tr-sub-inline"> after {T.above}</span> : null}</b></div>}
            {T.shareOfAll !== null && <div><span>Share of all stablecoins</span><b>{T.shareOfAll.toFixed(1)}%</b></div>}
          </div>
        )}
        {movers.length > 0 && (
          <p className="st-movers">
            Biggest moves this week: {movers.map((m, i) => (
              <span key={m.id}>{i > 0 ? ", " : ""}<b>{m.symbol}</b> <span className={cls(m.d7)}>{flow(m.d7)}</span></span>
            ))}.
          </p>
        )}
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Reading stablecoin supply on Solana</div>}

      {state === "ready" && (
        <div className="st-charts">
          <section className="tr-chart-wrap">
            <h2 className="tr-h2">Stablecoins on Solana against the SOL price</h2>
            {histState === "loading" && <div className="faint loading tr-chart-msg">Loading two years of daily supply</div>}
            {histState === "error" && <div className="faint tr-chart-msg">The supply history couldn&apos;t be loaded right now.</div>}
            {hist && <SupplyChart supply={hist.supply} price={hist.price} />}
          </section>
          <section className="tr-chart-wrap">
            <h2 className="tr-h2">Weekly net flow</h2>
            {hist && <FlowChart weekly={hist.weekly} />}
            {histState === "ready" && <p className="faint tr-note">Change in total supply on Solana, week by week, over the last year.</p>}
          </section>
        </div>
      )}

      {state === "ready" && data && (
        <div className="sheet">
          <table className="grid tr-table">
            <thead>
              <tr>
                <th>Stablecoin</th>
                {th("onSolana", "On Solana")}
                {th("d1", "24h", "hide-sm")}
                {th("d7", "7 days")}
                {th("d30", "30 days", "hide-sm")}
                {th("solanaShare", "Share on Solana", "hide-sm")}
                <th className="hide-sm">Price</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const p = peg(r);
                return (
                  <tr key={r.id}>
                    <td>
                      <div className="tok">{r.symbol}</div>
                      <div className="tok-sub">{r.name}{r.mechanism ? `, ${r.mechanism.replace(/-/g, " ")}` : ""}</div>
                    </td>
                    <td className="num">{fmtUsd(r.onSolana)}{r.onchainSupply !== null && <div className="tok-sub hide-sm" title="Tokens minted on Solana, read live from Solana RPC. Includes coins the issuer holds but has not put into circulation.">{fmtUsd(r.onchainSupply).replace("$", "")} minted onchain</div>}</td>
                    <td className={`num hide-sm ${cls(r.d1)}`}>{flow(r.d1)}</td>
                    <td className={`num ${cls(r.d7)}`}>{flow(r.d7)}</td>
                    <td className={`num hide-sm ${cls(r.d30)}`}>{flow(r.d30)}</td>
                    <td className="num hide-sm">{r.solanaShare !== null ? `${r.solanaShare.toFixed(r.solanaShare >= 10 ? 0 : 1)}%` : "-"}</td>
                    <td className="num hide-sm">
                      {r.price !== null ? `$${r.price.toFixed(4)}` : <span className="faint">-</span>}
                      {p !== null && Math.abs(p) >= 0.5 && <div className="tok-sub down">Off peg {p > 0 ? "+" : ""}{p.toFixed(2)}%</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length > 15 && (
            <div className="scr-more"><button className="btn" onClick={() => setAll((a) => !a)}>{all ? "Show the top 15" : `Show all ${rows.length} stablecoins`}</button></div>
          )}
        </div>
      )}

      {state === "ready" && (
        <p className="faint tr-note">
          Supply and flows: DefiLlama stablecoins data, counting coins in circulation (non-dollar coins converted at their price). Minted onchain:
          read live from Solana RPC, which also counts coins the issuer holds but has not released. Prices and the share of each coin that lives on
          Solana: CoinGecko. A price 0.5% or more away from $1 is marked as off peg.
        </p>
      )}
    </>
  );
}
