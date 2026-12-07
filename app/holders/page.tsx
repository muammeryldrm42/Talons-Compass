"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { TokenLogo } from "@/components/TokenLogo";
import { Spark } from "@/components/Spark";

interface Row { mint: string; symbol: string; name: string; image: string | null; price: number; change24h: number; liquidity: number; holders: number; change24hHolders: number | null; change7dHolders: number | null; pct24h: number | null; pct7d: number | null; spark: number[] }
type RS = { dir: string; strong: boolean } | "none" | "loading";
const LABEL: Record<string, string> = { bullish: "Buy", bearish: "Sell", neutral: "Neutral" };
const COLOR: Record<string, string> = { bullish: "var(--buy)", bearish: "var(--sell)", neutral: "var(--neutral)" };
const SORTS = [{ key: "p7", label: "Growth, 7 days" }, { key: "p24", label: "Growth, 24 hours" }, { key: "n7", label: "Holders added, 7 days" }, { key: "h", label: "Most holders" }] as const;
const n = (x: number) => x.toLocaleString("en-US");
const signed = (x: number | null) => (x === null ? "-" : `${x >= 0 ? "+" : ""}${n(x)}`);
const pct = (x: number | null) => (x === null ? "" : `${x >= 0 ? "+" : ""}${x.toFixed(Math.abs(x) >= 10 ? 0 : 1)}%`);

export default function HoldersPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [checked, setChecked] = useState(0);
  const [at, setAt] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [reads, setReads] = useState<Record<string, RS>>({});
  const [tab, setTab] = useState<"up" | "down">("up");
  const [sort, setSort] = useState<string>("p7");

  useEffect(() => {
    document.title = "Holder growth | Talons Compass";
    fetch("/api/holders-growth").then(async (r) => {
      const x = await r.json();
      if (!r.ok) { setError(x.error || "request failed"); setState("error"); return; }
      const list: Row[] = x.tokens || [];
      setRows(list); setChecked(x.checked || 0); setAt(x.at); setState("ready");
      let i = 0;
      const worker = async () => {
        while (i < list.length) {
          const t = list[i++];
          setReads((m) => ({ ...m, [t.mint]: "loading" }));
          try { const b = await (await fetch(`/api/badge?q=${t.mint}`)).json(); setReads((m) => ({ ...m, [t.mint]: b?.found && b.read ? { dir: b.read.dir, strong: b.read.strong } : "none" })); }
          catch { setReads((m) => ({ ...m, [t.mint]: "none" })); }
        }
      };
      Promise.all(Array.from({ length: 4 }, worker));
    }).catch(() => { setError("Couldn't reach the server. Check your connection and reload."); setState("error"); });
  }, []);

  const key = (r: Row) => (sort === "p24" ? r.pct24h : sort === "n7" ? r.change7dHolders : sort === "h" ? r.holders : r.pct7d ?? r.pct24h);
  const shown = useMemo(() => {
    const l = rows.filter((r) => { const g = r.pct7d ?? r.pct24h ?? 0; return tab === "up" ? g >= 0 : g < 0; });
    return l.sort((a, b) => tab === "up" || sort === "h" ? (key(b) ?? -1e18) - (key(a) ?? -1e18) : (key(a) ?? 1e18) - (key(b) ?? 1e18));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, tab, sort]);
  const growing = rows.filter((r) => (r.pct7d ?? r.pct24h ?? 0) >= 0).length;
  const best = [...rows].filter((r) => r.pct7d !== null).sort((a, b) => b.pct7d! - a.pct7d!)[0];

  return (
    <>
      <section className="tr-head">
        <h1>{state !== "ready" ? "Which Solana tokens are gaining holders" : best ? `${best.symbol} gained the most holders this week: ${signed(best.change7dHolders)} (${pct(best.pct7d)})` : "Which Solana tokens are gaining holders"}</h1>
        <p>
          {state === "ready" && rows.length ? `${growing} of ${rows.length} trending and most traded Solana tokens have more holders than a week ago. ` : ""}
          Price can be pushed by a few wallets; a growing holder count means new people are actually buying in. Next to each token is the Compass read,
          so you can see when both agree.
        </p>
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Loading holder history for trending and most traded tokens</div>}

      {state === "ready" && (
        <>
          <div className="fr-bar">
            <div className="fr-tabs" role="tablist" aria-label="Show">
              <button role="tab" aria-selected={tab === "up"} className={`fr-tab fr-safe ${tab === "up" ? "on" : ""}`} onClick={() => setTab("up")}>Gaining holders <b>{growing}</b></button>
              <button role="tab" aria-selected={tab === "down"} className={`fr-tab fr-danger ${tab === "down" ? "on" : ""}`} onClick={() => setTab("down")}>Losing holders <b>{rows.length - growing}</b></button>
            </div>
            <label className="fr-sort"><span>Sort</span><select value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
          </div>
          {!shown.length ? <div className="sheet empty">{rows.length ? "No token in this group right now." : "CoinGecko has no holder history for these tokens right now."}</div> : (
            <div className="sheet dx-table">
              <table className="grid">
                <caption className="sr-only">Holder growth of Solana tokens</caption>
                <thead><tr><th>Token</th><th>Holders</th><th>24 hours</th><th>7 days</th><th className="hide-sm">Trend</th><th className="hide-sm">Price 24h</th><th>Read</th></tr></thead>
                <tbody>
                  {shown.map((r) => {
                    const rd = reads[r.mint];
                    const g = r.pct7d ?? r.pct24h ?? 0;
                    return (
                      <tr key={r.mint}>
                        <td><div className="tok-cell"><TokenLogo src={r.image} symbol={r.symbol} size={24} /><div><Link href={`/token/${r.mint}`} className="tok tok-link">{r.symbol}</Link><div className="tok-sub">{r.name !== r.symbol ? r.name : ""}</div></div></div></td>
                        <td className="num">{n(r.holders)}</td>
                        <td className={`num ${(r.change24hHolders ?? 0) >= 0 ? "up" : "down"}`}>{signed(r.change24hHolders)}<div className="tok-sub">{pct(r.pct24h)}</div></td>
                        <td className={`num ${(r.change7dHolders ?? 0) >= 0 ? "up" : "down"}`}>{signed(r.change7dHolders)}<div className="tok-sub">{r.pct7d === null ? "under 7 days of data" : pct(r.pct7d)}</div></td>
                        <td className="hide-sm"><Spark values={r.spark} up={g >= 0} label={`${r.symbol} holders over the last 7 days, ${g >= 0 ? "rising" : "falling"}`} /></td>
                        <td className={`num hide-sm ${r.change24h >= 0 ? "up" : "down"}`}>{pct(r.change24h)}</td>
                        <td>{rd === "loading" || rd === undefined ? <span className="faint loading">Reading</span> : rd === "none" ? <span className="faint">-</span> : <span className="fr-call" style={{ background: COLOR[rd.dir] }}>{rd.strong ? `Strong ${LABEL[rd.dir].toLowerCase()}` : LABEL[rd.dir]}</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="faint fr-foot">
            Holder counts come from CoinGecko&apos;s onchain holder history (in beta) for {rows.length} of the {checked} trending and most traded Solana tokens;
            tokens without history are left out. A holder is any wallet with a balance, so airdrops and dust can add holders too. Updated{" "}
            {at ? new Date(at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "-"}. Data by CoinGecko API. Not financial advice.
          </p>
        </>
      )}
    </>
  );
}
