"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { TokenLogo } from "@/components/TokenLogo";
import { fmtPrice } from "@/lib/format";

interface Row {
  id: string; symbol: string; name: string; mint: string; image: string | null; searchRank: number; marketCapRank: number | null;
  price: number | null; change24h: number | null; marketCap: number | null; volume24h: number | null;
}
interface Read { dir: string; strong: boolean; score: number }
type ReadState = Read | "none" | "loading";

const LABEL: Record<string, string> = { bullish: "Buy", bearish: "Sell", neutral: "Neutral" };
const COLOR: Record<string, string> = { bullish: "var(--buy)", bearish: "var(--sell)", neutral: "var(--neutral)" };
const pct = (n: number | null) => (n === null ? "-" : `${n >= 0 ? "+" : ""}${n.toFixed(Math.abs(n) >= 100 ? 0 : 1)}%`);
const usd = (n: number | null) => (n === null || n === 0 ? "-" : n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${(n / 1e3).toFixed(0)}K`);
const call = (r: Read) => (r.strong ? `Strong ${LABEL[r.dir].toLowerCase()}` : LABEL[r.dir]);

// What the search interest and the chart say together, in a few words
function verdict(change: number | null, r: Read): string {
  const up = (change ?? 0) > 0;
  if (r.dir === "neutral") return "The chart hasn't picked a side";
  if (r.dir === "bullish") return up ? "Interest and the chart agree" : "Falling today, but the chart reads Buy";
  return up ? "Interest is ahead of the chart" : "Searched while it falls";
}

export default function SearchedPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [at, setAt] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [reads, setReads] = useState<Record<string, ReadState>>({});

  useEffect(() => {
    document.title = "Most searched on CoinGecko | Talons Compass";
    fetch("/api/searched").then(async (r) => {
      const x = await r.json();
      if (!r.ok) { setError(x.error || "request failed"); setState("error"); return; }
      const list: Row[] = x.tokens || [];
      setRows(list); setTotal(x.totalTrending || 0); setAt(x.at); setState("ready");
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

  const lead = rows.find((r) => typeof reads[r.mint] === "object");
  const leadRead = lead ? (reads[lead.mint] as Read) : null;
  const headline = state !== "ready" ? "What people search on CoinGecko, next to what the chart says"
    : !rows.length ? `None of the ${total} most searched coins on CoinGecko is a Solana token right now`
    : lead && leadRead ? `Everyone is searching ${lead.symbol} on CoinGecko, and Compass reads ${call(leadRead)}`
    : `${rows.length} of the ${total} most searched coins on CoinGecko are Solana tokens`;

  return (
    <>
      <section className="tr-head">
        <h1>{headline}</h1>
        <p>
          {state === "ready" && rows.length ? `${rows.length} of the ${total} most searched coins on CoinGecko right now are Solana tokens. ` : ""}
          Search interest shows what people are curious about; the Compass read shows what the chart says. When the two disagree, the crowd may be early,
          or late. Refreshed every 5 minutes.
        </p>
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Loading CoinGecko&apos;s trending searches</div>}

      {state === "ready" && (
        rows.length === 0 ? (
          <div className="sheet empty">No Solana token is among CoinGecko&apos;s most searched coins right now. Check back in a few minutes.</div>
        ) : (
          <ol className="ms-list">
            {rows.map((r) => {
              const rd = reads[r.mint];
              return (
                <li key={r.id} className="ms-card">
                  <span className="ms-rank num" title={`Number ${r.searchRank} of the ${total} most searched coins on CoinGecko`}>#{r.searchRank}</span>
                  <TokenLogo src={r.image} symbol={r.symbol} size={34} />
                  <div className="ms-id">
                    <Link href={`/token/${r.mint}`} className="tok tok-link">{r.symbol}</Link>
                    <div className="tok-sub">{r.name}{r.marketCapRank ? ` · market cap #${r.marketCapRank}` : ""}</div>
                  </div>
                  <div className="ms-px num">
                    <b>{r.price === null ? "-" : fmtPrice(r.price)}</b>
                    <span className={(r.change24h ?? 0) >= 0 ? "up" : "down"}>{pct(r.change24h)}</span>
                  </div>
                  <div className="ms-mc num hide-sm"><span>Market cap</span><b>{usd(r.marketCap)}</b></div>
                  <div className="ms-read">
                    {rd === "loading" || rd === undefined ? <span className="faint loading">Reading</span>
                      : rd === "none" ? <span className="faint">No read yet</span>
                      : <>
                          <span className="fr-call" style={{ background: COLOR[rd.dir] }}>{call(rd)}</span>
                          <span className="ms-note">{verdict(r.change24h, rd)}</span>
                        </>}
                  </div>
                </li>
              );
            })}
          </ol>
        )
      )}
      {state === "ready" && (
        <p className="faint fr-foot">
          The rank is the coin&apos;s place among the {total} coins CoinGecko shows as most searched, across every chain; only tokens whose home chain is Solana
          are listed. Updated {at ? new Date(at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "-"}. Data by CoinGecko API. Not financial advice.
        </p>
      )}
    </>
  );
}
