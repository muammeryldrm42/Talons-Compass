"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { TokenLogo } from "@/components/TokenLogo";

interface Row { id: string; symbol: string; name: string; image: string | null; mint: string; price: number | null; circulatingPct: number | null; marketCap: number | null; fdv: number | null; fdvRatio: number | null; lockedUsd: number | null }
const SORTS = [{ key: "circ", label: "Least circulating" }, { key: "fdv", label: "Highest FDV to market cap" }, { key: "locked", label: "Most value not circulating" }, { key: "mc", label: "Market cap" }] as const;
const usd = (n: number | null) => (n === null ? "-" : n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${(n / 1e3).toFixed(0)}K`);
const HIGH = 3;

export default function DilutionPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [at, setAt] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [sort, setSort] = useState<string>("circ");
  const [only, setOnly] = useState(false);

  useEffect(() => {
    document.title = "Supply and dilution | Talons Compass";
    fetch("/api/dilution").then(async (r) => {
      const x = await r.json();
      if (!r.ok) { setError(x.error || "request failed"); setState("error"); return; }
      setRows(x.tokens || []); setAt(x.at); setState("ready");
    }).catch(() => { setError("Couldn't reach the server. Check your connection and reload."); setState("error"); });
  }, []);

  const heavy = (r: Row) => (r.circulatingPct !== null && r.circulatingPct < 50) || (r.fdvRatio !== null && r.fdvRatio >= HIGH);
  const shown = useMemo(() => {
    const l = rows.filter((r) => !only || heavy(r));
    if (sort === "fdv") l.sort((a, b) => (b.fdvRatio ?? 0) - (a.fdvRatio ?? 0));
    else if (sort === "locked") l.sort((a, b) => (b.lockedUsd ?? 0) - (a.lockedUsd ?? 0));
    else if (sort === "mc") l.sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0));
    else l.sort((a, b) => (a.circulatingPct ?? 101) - (b.circulatingPct ?? 101));
    return l;
  }, [rows, sort, only]);
  const heavyCount = rows.filter(heavy).length;
  const lockedTotal = rows.reduce((a, r) => a + (r.lockedUsd ?? 0), 0);

  return (
    <>
      <section className="tr-head">
        <h1>{state === "ready" && rows.length ? `${heavyCount} of ${rows.length} big Solana tokens have most of their supply still to come` : "How much of a token's supply is still to come"}</h1>
        <p>
          {state === "ready" && rows.length ? `${usd(lockedTotal)} of value across these tokens isn't circulating yet. ` : ""}
          Tokens that aren&apos;t circulating yet (team, investor and treasury allocations) usually reach the market over time, and every unlock adds supply.
          A token with a small share circulating, or a fully diluted value far above its market cap, has a lot of selling still ahead of it.
        </p>
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Loading supply data from CoinGecko</div>}

      {state === "ready" && (
        <>
          <div className="fr-bar">
            <div className="fr-tabs" role="tablist" aria-label="Show">
              <button role="tab" aria-selected={!only} className={`fr-tab ${!only ? "on" : ""}`} onClick={() => setOnly(false)}>All <b>{rows.length}</b></button>
              <button role="tab" aria-selected={only} className={`fr-tab fr-danger ${only ? "on" : ""}`} onClick={() => setOnly(true)}>Most still to come <b>{heavyCount}</b></button>
            </div>
            <label className="fr-sort"><span>Sort</span><select value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
          </div>
          {!shown.length ? <div className="sheet empty">No token matches.</div> : (
            <div className="sheet dx-table">
              <table className="grid">
                <caption className="sr-only">Circulating supply and fully diluted value of Solana tokens</caption>
                <thead><tr><th>Token</th><th>Circulating</th><th>FDV / market cap</th><th className="hide-sm">Not circulating, in dollars</th><th className="hide-sm">Market cap</th></tr></thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.id} className={heavy(r) ? "fu-risk" : ""}>
                      <td><div className="tok-cell"><TokenLogo src={r.image} symbol={r.symbol} size={24} /><div><Link href={`/token/${r.mint}`} className="tok tok-link">{r.symbol}</Link><div className="tok-sub">{r.name}</div></div></div></td>
                      <td>
                        <div className="ath-cell num">
                          <span>{r.circulatingPct === null ? "-" : `${r.circulatingPct.toFixed(0)}%`}</span>
                          {r.circulatingPct !== null && <span className="ath-bar" aria-hidden="true"><span style={{ width: `${Math.max(2, r.circulatingPct)}%` }} /></span>}
                        </div>
                      </td>
                      <td className={`num ${r.fdvRatio !== null && r.fdvRatio >= HIGH ? "down" : ""}`}>{r.fdvRatio === null ? "-" : `${r.fdvRatio.toFixed(1)}x`}</td>
                      <td className="num hide-sm">{usd(r.lockedUsd)}</td>
                      <td className="num hide-sm">{usd(r.marketCap)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="faint fr-foot">
            Circulating is circulating supply over total supply (or max supply when total isn&apos;t reported). FDV is the price times total supply; a ratio
            of {HIGH}x or more, or under 50% circulating, is flagged. Solana-native tokens over $5M market cap from CoinGecko&apos;s Solana ecosystem; stablecoins, wrapped tokens and
            tokens without a verified circulating supply are left out. Supply figures come from the projects through CoinGecko and can lag unlocks. Updated{" "}
            {at ? new Date(at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "-"}. Data by CoinGecko API. Not financial advice.
          </p>
        </>
      )}
    </>
  );
}
