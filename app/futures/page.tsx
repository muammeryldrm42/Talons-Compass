"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { TokenLogo } from "@/components/TokenLogo";
import { futuresNote, fundingTxt, CROWDED_LONG, CROWDED_SHORT } from "@/lib/futuresNote";

interface Fut { id: string; symbol: string; name: string; mint: string | null; price: number | null; change24h: number | null; openInterest: number; oiChange1h: number | null; oiChange24h: number | null; funding: number | null; volume: number | null }
interface Read { dir: string; strong: boolean; image: string | null; symbol: string | null }
type RS = Read | "none" | "loading";

const LABEL: Record<string, string> = { bullish: "Buy", bearish: "Sell", neutral: "Neutral" };
const COLOR: Record<string, string> = { bullish: "var(--buy)", bearish: "var(--sell)", neutral: "var(--neutral)" };
const SORTS = [{ key: "oi", label: "Open interest" }, { key: "fund", label: "Funding, highest" }, { key: "fundlow", label: "Funding, lowest" }, { key: "oich", label: "Open interest change" }] as const;
const usd = (n: number | null) => (n === null ? "-" : n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${(n / 1e3).toFixed(0)}K`);
const pct = (n: number | null) => (n === null ? "-" : `${n >= 0 ? "+" : ""}${n.toFixed(Math.abs(n) >= 100 ? 0 : 1)}%`);

export default function FuturesPage() {
  const [rows, setRows] = useState<Fut[]>([]);
  const [at, setAt] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [reads, setReads] = useState<Record<string, RS>>({});
  const [sort, setSort] = useState<string>("oi");
  const [onlyRisk, setOnlyRisk] = useState(false);

  useEffect(() => {
    document.title = "Futures on Solana tokens | Talons Compass";
    fetch("/api/futures").then(async (r) => {
      const x = await r.json();
      if (!r.ok) { setError(x.error || "request failed"); setState("error"); return; }
      const list: Fut[] = x.tokens || [];
      setRows(list); setAt(x.at); setState("ready");
      let i = 0;
      const worker = async () => {
        while (i < list.length) {
          const t = list[i++];
          if (!t.mint) { setReads((m) => ({ ...m, [t.id]: "none" })); continue; }
          setReads((m) => ({ ...m, [t.id]: "loading" }));
          try {
            const b = await (await fetch(`/api/badge?q=${t.mint}`)).json();
            setReads((m) => ({ ...m, [t.id]: b?.found ? { dir: b.read?.dir || "", strong: !!b.read?.strong, image: b.image || null, symbol: b.symbol || null } : "none" }));
          } catch { setReads((m) => ({ ...m, [t.id]: "none" })); }
        }
      };
      Promise.all(Array.from({ length: 4 }, worker));
    }).catch(() => { setError("Couldn't reach the server. Check your connection and reload."); setState("error"); });
  }, []);

  const readOf = (id: string) => { const r = reads[id]; return typeof r === "object" && r.dir ? r.dir : null; };
  const shown = useMemo(() => {
    let l = [...rows];
    if (onlyRisk) l = l.filter((t) => futuresNote(t, readOf(t.id))?.risk);
    if (sort === "fund") l.sort((a, b) => (b.funding ?? -9) - (a.funding ?? -9));
    else if (sort === "fundlow") l.sort((a, b) => (a.funding ?? 9) - (b.funding ?? 9));
    else if (sort === "oich") l.sort((a, b) => (b.oiChange24h ?? -999) - (a.oiChange24h ?? -999));
    else l.sort((a, b) => b.openInterest - a.openInterest);
    return l;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort, onlyRisk, reads]);

  const withF = rows.filter((t) => t.funding !== null);
  const pos = withF.filter((t) => t.funding! > 0).length;
  const totalOi = rows.reduce((a, t) => a + t.openInterest, 0);
  const atRisk = rows.filter((t) => futuresNote(t, readOf(t.id))?.risk).length;
  const headline = !rows.length ? "No Solana token has futures data right now"
    : pos >= withF.length * 0.7 ? `Leverage on Solana tokens leans long: funding is positive on ${pos} of ${withF.length}`
    : pos <= withF.length * 0.3 ? `Leverage on Solana tokens leans short: funding is negative on ${withF.length - pos} of ${withF.length}`
    : `Leverage on Solana tokens is split: funding is positive on ${pos} of ${withF.length}`;

  return (
    <>
      <section className="tr-head">
        <h1>{state === "ready" ? headline : "What leverage says about Solana tokens"}</h1>
        <p>
          {state === "ready" && rows.length ? `${usd(totalOi)} of open interest across ${rows.length} Solana tokens with futures. ` : ""}
          Open interest is how much money sits in leveraged positions; funding shows who pays to keep them open. Positive funding means longs pay shorts,
          so the crowd leans long. Next to each token is the Compass read on the spot chart, and a warning when the crowd and the chart disagree.
        </p>
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Loading open interest and funding from CoinGecko</div>}

      {state === "ready" && rows.length > 0 && (
        <>
          <div className="fr-bar">
            <div className="fr-tabs" role="tablist" aria-label="Show">
              <button role="tab" aria-selected={!onlyRisk} className={`fr-tab ${!onlyRisk ? "on" : ""}`} onClick={() => setOnlyRisk(false)}>All <b>{rows.length}</b></button>
              <button role="tab" aria-selected={onlyRisk} className={`fr-tab fr-danger ${onlyRisk ? "on" : ""}`} onClick={() => setOnlyRisk(true)}>Crowd against the chart <b>{atRisk}</b></button>
            </div>
            <label className="fr-sort"><span>Sort</span>
              <select value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
            </label>
          </div>

          {!shown.length ? <div className="sheet empty">No token has the crowd leaning against the chart right now.</div> : (
            <div className="sheet dx-table">
              <table className="grid">
                <caption className="sr-only">Open interest, funding and the Compass read for Solana tokens with futures</caption>
                <thead><tr><th>Token</th><th>Open interest</th><th className="hide-sm">24h change</th><th>Funding</th><th className="hide-sm">Futures volume</th><th>Read</th><th className="hide-sm">What it means</th></tr></thead>
                <tbody>
                  {shown.map((t) => {
                    const r = reads[t.id];
                    const note = futuresNote(t, readOf(t.id));
                    const sym = typeof r === "object" && r.symbol ? r.symbol : t.symbol;
                    return (
                      <tr key={t.id} className={note?.risk ? "fu-risk" : ""}>
                        <td>
                          <div className="tok-cell">
                            <TokenLogo src={typeof r === "object" ? r.image : null} symbol={sym} size={24} />
                            <div>{t.mint ? <Link href={`/token/${t.mint}`} className="tok tok-link">{sym}</Link> : <b>{sym}</b>}<div className="tok-sub">{pct(t.change24h)} price</div></div>
                          </div>
                        </td>
                        <td className="num">{usd(t.openInterest)}</td>
                        <td className={`num hide-sm ${(t.oiChange24h ?? 0) >= 0 ? "up" : "down"}`}>{pct(t.oiChange24h)}</td>
                        <td className={`num ${t.funding === null ? "" : t.funding >= CROWDED_LONG ? "down" : t.funding <= CROWDED_SHORT ? "up" : ""}`}>{fundingTxt(t.funding)}</td>
                        <td className="num hide-sm">{usd(t.volume)}</td>
                        <td>{r === "loading" || r === undefined ? <span className="faint loading">Reading</span> : r === "none" || !r.dir ? <span className="faint">-</span> : <span className="fr-call" style={{ background: COLOR[r.dir] }}>{r.strong ? `Strong ${LABEL[r.dir].toLowerCase()}` : LABEL[r.dir]}</span>}</td>
                        <td className="hide-sm fu-note">{note ? note.text : <span className="faint">Nothing unusual</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="faint fr-foot">
            Open interest, its change, funding and volume are CoinGecko&apos;s totals per coin across the exchanges it tracks. Funding is shown per funding
            period; {fundingTxt(CROWDED_LONG)} or more counts as crowded long, {fundingTxt(CROWDED_SHORT)} or less as crowded short. Only Solana-native
            tokens are listed. CoinGecko has no liquidation data, so liquidation levels aren&apos;t shown. Updated{" "}
            {at ? new Date(at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "-"}. Data by CoinGecko API. Not financial advice.
          </p>
        </>
      )}
      {state === "ready" && !rows.length && <div className="sheet empty">CoinGecko reports no futures open interest for Solana-native tokens right now.</div>}
    </>
  );
}
