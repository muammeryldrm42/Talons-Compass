"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { TokenLogo } from "@/components/TokenLogo";
import { fmtPrice } from "@/lib/format";

interface Row {
  id: string; symbol: string; name: string; image: string | null; mint: string; price: number; marketCap: number | null; rank: number | null;
  ath: number; athDate: string | null; fromAth: number | null; toAth: number | null; change24h: number | null; change7d: number | null; change30d: number | null;
}
interface Read { dir: string; strong: boolean; score: number }
type ReadState = Read | "none" | "loading";

const LABEL: Record<string, string> = { bullish: "Buy", bearish: "Sell", neutral: "Neutral" };
const COLOR: Record<string, string> = { bullish: "var(--buy)", bearish: "var(--sell)", neutral: "var(--neutral)" };
const VIEWS = [
  { key: "all", label: "All" },
  { key: "recovery", label: "Recovery candidates" },
  { key: "near", label: "Near their high" },
] as const;
const SORTS = [
  { key: "far", label: "Furthest from high" },
  { key: "near", label: "Closest to high" },
  { key: "mcap", label: "Market cap" },
  { key: "d30", label: "30 day change" },
] as const;
const RECOVERY_BELOW = -70;
const NEAR_WITHIN = -15;

const pct = (n: number | null) => (n === null ? "-" : `${n >= 0 ? "+" : ""}${n.toFixed(Math.abs(n) >= 100 ? 0 : 1)}%`);
const mcap = (n: number | null) => (n === null ? "-" : n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : `$${(n / 1e6).toFixed(0)}M`);
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "-");
const times = (toAth: number | null) => (toAth === null ? "-" : toAth < 1 ? "at its high" : `${(toAth / 100 + 1).toFixed(toAth >= 900 ? 0 : 1)}x`);

export default function AthPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [at, setAt] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [reads, setReads] = useState<Record<string, ReadState>>({});
  const [view, setView] = useState<string>("all");
  const [sort, setSort] = useState<string>("far");

  useEffect(() => {
    document.title = "Distance from all-time high | Talons Compass";
    fetch("/api/ath").then(async (r) => {
      const x = await r.json();
      if (!r.ok) { setError(x.error || "request failed"); setState("error"); return; }
      setRows(x.tokens || []); setAt(x.at); setState("ready");
      // Reads arrive token by token; each is cached on the CDN
      const list: Row[] = x.tokens || [];
      let i = 0;
      const worker = async () => {
        while (i < list.length) {
          const t = list[i++];
          setReads((m) => ({ ...m, [t.mint]: "loading" }));
          try {
            const b = await (await fetch(`/api/badge?q=${t.mint}`)).json();
            setReads((m) => ({ ...m, [t.mint]: b?.found && b.read ? { dir: b.read.dir, strong: b.read.strong, score: b.read.score } : "none" }));
          } catch { setReads((m) => ({ ...m, [t.mint]: "none" })); }
        }
      };
      Promise.all(Array.from({ length: 4 }, worker));
    }).catch(() => { setError("Couldn't reach the server. Check your connection and reload."); setState("error"); });
  }, []);

  const shown = useMemo(() => {
    let l = rows.filter((r) => r.fromAth !== null);
    if (view === "recovery") l = l.filter((r) => r.fromAth! <= RECOVERY_BELOW && typeof reads[r.mint] === "object" && (reads[r.mint] as Read).dir === "bullish");
    if (view === "near") l = l.filter((r) => r.fromAth! >= NEAR_WITHIN);
    const s = [...l];
    if (sort === "far") s.sort((a, b) => a.fromAth! - b.fromAth!);
    else if (sort === "near") s.sort((a, b) => b.fromAth! - a.fromAth!);
    else if (sort === "mcap") s.sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0));
    else s.sort((a, b) => (b.change30d ?? -1e9) - (a.change30d ?? -1e9));
    return s;
  }, [rows, view, sort, reads]);

  const median = rows.length ? [...rows].map((r) => r.fromAth ?? 0).sort((a, b) => a - b)[Math.floor(rows.length / 2)] : null;
  const recovering = rows.filter((r) => (r.fromAth ?? 0) <= RECOVERY_BELOW && typeof reads[r.mint] === "object" && (reads[r.mint] as Read).dir === "bullish").length;
  const readsDone = rows.length > 0 && rows.every((r) => reads[r.mint] && reads[r.mint] !== "loading");

  return (
    <>
      <section className="tr-head">
        <h1>{median !== null ? `The typical big Solana token sits ${Math.abs(median).toFixed(0)}% below its all-time high` : "How far Solana tokens are from their all-time high"}</h1>
        <p>
          The {rows.length || 60} largest Solana-native tokens over $10M market cap, with how far each is from its all-time high, the gain it would take to
          get back there, and the Compass read. Recovery candidates are at least 70% below their high with a Buy read today
          {readsDone ? `: ${recovering} right now.` : "."}
        </p>
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Loading all-time highs from CoinGecko</div>}

      {state === "ready" && (
        <>
          <div className="fr-bar">
            <div className="fr-tabs" role="tablist" aria-label="View">
              {VIEWS.map((v) => <button key={v.key} role="tab" aria-selected={view === v.key} className={`fr-tab ${view === v.key ? "on" : ""}`} onClick={() => setView(v.key)}>{v.label}</button>)}
            </div>
            <label className="fr-sort"><span>Sort</span>
              <select value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
            </label>
          </div>

          {!shown.length ? (
            <div className="sheet empty">
              {view === "recovery" ? (readsDone ? "No token is 70% or more below its high with a Buy read right now." : "Reads are still coming in. Recovery candidates appear as they arrive.") : "No token is within 15% of its all-time high right now."}
            </div>
          ) : (
            <div className="sheet dx-table">
              <table className="grid">
                <caption className="sr-only">Distance from all-time high</caption>
                <thead>
                  <tr><th>Token</th><th className="hide-sm">Price</th><th>From high</th><th className="hide-sm">Back to high</th><th className="hide-sm">High set</th><th className="hide-sm">30d</th><th>Read</th></tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const rd = reads[r.mint];
                    return (
                      <tr key={r.id}>
                        <td>
                          <div className="tok-cell">
                            <TokenLogo src={r.image} symbol={r.symbol} size={26} />
                            <div><Link href={`/token/${r.mint}`} className="tok tok-link">{r.symbol}</Link><div className="tok-sub">{r.name} · {mcap(r.marketCap)}</div></div>
                          </div>
                        </td>
                        <td className="num hide-sm">{fmtPrice(r.price)}</td>
                        <td>
                          <div className="ath-cell num">
                            <span className={r.fromAth! >= NEAR_WITHIN ? "up" : r.fromAth! <= RECOVERY_BELOW ? "down" : ""}>{pct(r.fromAth)}</span>
                            <span className="ath-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, Math.max(2, 100 + r.fromAth!))}%` }} /></span>
                          </div>
                        </td>
                        <td className="num hide-sm">{times(r.toAth)}</td>
                        <td className="hide-sm faint">{when(r.athDate)}</td>
                        <td className={`num hide-sm ${(r.change30d ?? 0) >= 0 ? "up" : "down"}`}>{pct(r.change30d)}</td>
                        <td>
                          {rd === "loading" || rd === undefined ? <span className="faint loading">Reading</span>
                            : rd === "none" ? <span className="faint">-</span>
                            : <span className="fr-call" style={{ background: COLOR[rd.dir] }}>{rd.strong ? `Strong ${LABEL[rd.dir].toLowerCase()}` : LABEL[rd.dir]}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="faint fr-foot">
            The bar shows the price as a share of the all-time high. &ldquo;Back to high&rdquo; is how many times the price has to multiply to reach it.
            Coins bridged in from other chains, stablecoins and wrapped tokens are left out. A token far below its high is not cheap by default: many never
            come back. Updated {at ? new Date(at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "-"}. Data by CoinGecko API. Not financial advice.
          </p>
        </>
      )}
    </>
  );
}
