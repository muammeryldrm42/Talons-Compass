"use client";
import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { WSOL, fmtUsd, fmtPrice } from "@/lib/format";
import type { TreasuryCompany } from "@/lib/treasury";
import { TreasuryChart } from "@/components/TreasuryChart";
import { CALL, DirResult } from "@/components/Reads";

interface Totals {
  sol: number; valueUsd: number; solPrice: number | null; supplyPct: number; marketCapDominance: number | null;
  knownCount: number; knownCost: number; knownValue: number; knownPnlUsd: number | null; knownPnlPct: number | null;
}
interface Tx { date: number | null; type: string; change: number | null; valueUsd: number | null; balance: number | null; avgEntry: number | null; source: string | null }
type SortKey = "sol" | "valueUsd" | "pnlPct" | "avgEntry" | "mNav";

const fmtSol = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 0 });
const fmtSolShort = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : n.toFixed(0));
const pctS = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(Math.abs(n) >= 10 ? 0 : 1)}%`;
const day = (ms: number) => new Date(ms).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

export default function TreasuriesPage() {
  const [data, setData] = useState<{ companies: TreasuryCompany[]; totals: Totals } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [hist, setHist] = useState<{ holdings: [number, number][]; price: [number, number][] } | null>(null);
  const [histState, setHistState] = useState<"loading" | "ready" | "error">("loading");
  const [solRead, setSolRead] = useState<DirResult | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "sol", desc: true });
  const [open, setOpen] = useState<string | null>(null);
  const [txs, setTxs] = useState<Record<string, Tx[] | "loading" | "error">>({});

  useEffect(() => {
    document.title = "SOL treasuries | Talons Compass";
    fetch("/api/treasury").then(async (r) => {
      const d = await r.json();
      if (!r.ok) { setError(d.missingKey ? "The CoinGecko API key is missing. Add COINGECKO_API_KEY to the server environment and redeploy." : `Couldn't load treasury data: ${d.error || "request failed"}.`); setState("error"); return; }
      setData(d); setState("ready");
    }).catch(() => { setError("Couldn't reach the server. Check your connection and reload."); setState("error"); });
    fetch("/api/treasury?view=history").then(async (r) => { const d = await r.json(); if (r.ok && d.holdings?.length) { setHist(d); setHistState("ready"); } else setHistState("error"); }).catch(() => setHistState("error"));
    (async () => {
      try {
        const u = await (await fetch(`/api/universe?mint=${WSOL}`)).json();
        const t = u.tokens?.[0];
        if (!t) return;
        const r = await fetch(`/api/direction?pool=${t.address}&mint=${WSOL}`);
        if (r.ok) { const d = await r.json(); if (d.overall?.tfAvailable) setSolRead(d); }
      } catch { /* read is optional here */ }
    })();
  }, []);

  const rows = useMemo(() => {
    if (!data) return [];
    const v = (c: TreasuryCompany): number | null => c[sort.key] as number | null;
    return [...data.companies].sort((a, b) => {
      const x = v(a), y = v(b);
      if (x === null && y === null) return b.sol - a.sol;
      if (x === null) return 1;
      if (y === null) return -1;
      return sort.desc ? y - x : x - y;
    });
  }, [data, sort]);

  const toggle = async (c: TreasuryCompany) => {
    const key = c.id || c.name;
    setOpen((o) => (o === key ? null : key));
    if (!c.id || txs[c.id]) return;
    setTxs((t) => ({ ...t, [c.id!]: "loading" }));
    try {
      const r = await fetch(`/api/treasury?entity=${c.id}`);
      const d = await r.json();
      setTxs((t) => ({ ...t, [c.id!]: r.ok ? d.transactions || [] : "error" }));
    } catch { setTxs((t) => ({ ...t, [c.id!]: "error" })); }
  };

  const T = data?.totals;
  const headline = !T ? "SOL on corporate balance sheets"
    : T.knownPnlPct !== null && T.knownCount > 0
      ? (T.knownPnlPct < 0
        ? `Companies that disclosed their cost are down ${Math.abs(Math.round(T.knownPnlPct))}% on their SOL`
        : `Companies that disclosed their cost are up ${Math.round(T.knownPnlPct)}% on their SOL`)
      : `Public companies hold ${fmtSolShort(T.sol)} SOL`;

  const th = (key: SortKey, label: string, cls = "") => (
    <th className={cls}>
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
          Every public company CoinGecko tracks with SOL on its balance sheet: how much it holds, what it paid, where it stands today, and every
          purchase with a link to the filing or press release behind it.
        </p>
        {T && (
          <div className="tr-stats num">
            <div><span>SOL held</span><b>{fmtSolShort(T.sol)}</b></div>
            <div><span>Worth</span><b>{fmtUsd(T.valueUsd)}</b></div>
            <div><span>Share of SOL supply</span><b>{T.supplyPct.toFixed(2)}%</b></div>
            <div><span>Companies</span><b>{data!.companies.length}</b></div>
            {T.knownPnlUsd !== null && (
              <div><span>Profit or loss ({T.knownCount} with known cost)</span><b className={T.knownPnlUsd >= 0 ? "up" : "down"}>{T.knownPnlUsd >= 0 ? "+" : "-"}{fmtUsd(Math.abs(T.knownPnlUsd))}</b></div>
            )}
            <div>
              <span>SOL price{solRead ? ", Compass read" : ""}</span>
              <b>{T.solPrice ? fmtPrice(T.solPrice) : "-"}{solRead && <span className="tr-read" style={{ color: CALL[solRead.overall.dir].color }}> {solRead.overall.strong ? `Strong ${CALL[solRead.overall.dir].label.toLowerCase()}` : CALL[solRead.overall.dir].label}</span>}</b>
            </div>
          </div>
        )}
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Loading treasury data from CoinGecko</div>}

      {state === "ready" && (
        <section className="tr-chart-wrap">
          <h2 className="tr-h2">SOL held by public companies, against the SOL price</h2>
          {histState === "loading" && <div className="faint loading tr-chart-msg">Building the history from each company&apos;s reports</div>}
          {histState === "error" && <div className="faint tr-chart-msg">The holding history couldn&apos;t be loaded right now.</div>}
          {hist && <TreasuryChart holdings={hist.holdings} price={hist.price} />}
          <p className="faint tr-note">Each company&apos;s balance is carried forward between its reports. The gold line is the SOL price over the last two years.</p>
        </section>
      )}

      {state === "ready" && data && (
        <div className="sheet">
          <table className="grid tr-table">
            <thead>
              <tr>
                <th>Company</th>
                {th("sol", "SOL held")}
                {th("valueUsd", "Value", "hide-sm")}
                {th("avgEntry", "Avg cost per SOL", "hide-sm")}
                {th("pnlPct", "Profit or loss")}
                {th("mNav", "mNAV", "hide-sm")}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const key = c.id || c.name;
                const isOpen = open === key;
                const tx = c.id ? txs[c.id] : undefined;
                return (
                  <Fragment key={key}>
                    <tr className="row" tabIndex={0} aria-expanded={isOpen} onClick={() => toggle(c)} onKeyDown={(e) => { if (e.key === "Enter") toggle(c); }}>
                      <td>
                        <div className="tr-co">
                          <span className="tr-caret" aria-hidden="true">{isOpen ? "▾" : "▸"}</span>
                          <div>
                            <div className="tok">{c.name}</div>
                            <div className="tok-sub">{[c.symbol, c.country].filter(Boolean).join(", ")}</div>
                          </div>
                        </div>
                      </td>
                      <td className="num">{fmtSol(c.sol)}<div className="tok-sub">{c.supplyPct.toFixed(3)}% of supply</div></td>
                      <td className="num hide-sm">{fmtUsd(c.valueUsd)}</td>
                      <td className="num hide-sm">{c.avgEntry ? fmtPrice(c.avgEntry) : <span className="faint">Not disclosed</span>}</td>
                      <td className="num">
                        {c.pnlPct !== null && c.pnlUsd !== null
                          ? <span className={c.pnlUsd >= 0 ? "up" : "down"}>{pctS(c.pnlPct)}<div className="tok-sub">{c.pnlUsd >= 0 ? "+" : "-"}{fmtUsd(Math.abs(c.pnlUsd))}</div></span>
                          : <span className="faint">Cost not disclosed</span>}
                      </td>
                      <td className="num hide-sm">{c.mNav ? `${c.mNav.toFixed(2)}x` : <span className="faint">-</span>}</td>
                    </tr>
                    {isOpen && (
                      <tr className="tr-detail">
                        <td colSpan={6}>
                          <div className="tr-detail-top">
                            {c.solShareOfTreasury !== null && <span>SOL is {c.solShareOfTreasury.toFixed(0)}% of its crypto treasury.</span>}
                            {c.mNav && <span>mNAV {c.mNav.toFixed(2)}x: the market values the company at {c.mNav.toFixed(2)} times its crypto.</span>}
                            {c.website && <a href={c.website} target="_blank" rel="noopener noreferrer nofollow">Website</a>}
                            {c.twitter && <a href={`https://x.com/${c.twitter}`} target="_blank" rel="noopener noreferrer nofollow">X</a>}
                          </div>
                          {!c.id && <p className="faint">CoinGecko has no transaction history for this company.</p>}
                          {tx === "loading" && <p className="faint loading">Loading purchases</p>}
                          {tx === "error" && <p className="faint">Couldn&apos;t load the transaction history right now.</p>}
                          {Array.isArray(tx) && tx.length === 0 && <p className="faint">No SOL transactions on record.</p>}
                          {Array.isArray(tx) && tx.length > 0 && (
                            <table className="tr-tx">
                              <thead><tr><th>Date</th><th>Change</th><th className="hide-sm">Paid</th><th className="hide-sm">Avg cost after</th><th className="hide-sm">Balance</th><th>Source</th></tr></thead>
                              <tbody>
                                {tx.map((t, i) => (
                                  <tr key={i}>
                                    <td>{t.date ? day(t.date) : "-"}</td>
                                    <td className={(t.change || 0) >= 0 ? "up num" : "down num"}>{t.change !== null ? `${t.change >= 0 ? "+" : ""}${fmtSol(t.change)}` : "-"}</td>
                                    <td className="num hide-sm">{t.valueUsd ? fmtUsd(t.valueUsd) : <span className="faint">-</span>}</td>
                                    <td className="num hide-sm">{t.avgEntry ? fmtPrice(t.avgEntry) : <span className="faint">-</span>}</td>
                                    <td className="num hide-sm">{t.balance !== null ? fmtSol(t.balance) : "-"}</td>
                                    <td>{t.source ? <a href={t.source} target="_blank" rel="noopener noreferrer nofollow">Filing</a> : <span className="faint">-</span>}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {state === "ready" && (
        <p className="faint tr-note">
          Profit or loss uses each company&apos;s disclosed total cost; companies that have not disclosed it are left out of the total, never counted as
          free. mNAV is the company&apos;s market value divided by the value of its crypto: above 1x the market pays a premium for the treasury, below
          1x a discount. Not financial advice. See also the <Link href="/token/So11111111111111111111111111111111111111112">SOL read</Link>.
        </p>
      )}
    </>
  );
}
