"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Insight, NewsItem, ago } from "@/components/InsightsPanel";
import { CALL, DirResult } from "@/components/Reads";

interface Related { id: string; symbol: string; name: string; mint: string | null; solana: boolean }
interface BInsight extends Insight { related: Related[] }
type ReadState = DirResult | "loading" | "none";

const READ_LIMIT = 16;
const callLabel = (r: DirResult) => (r.overall.strong ? `Strong ${CALL[r.overall.dir].label.toLowerCase()}` : CALL[r.overall.dir].label);

export default function BriefingPage() {
  const [d, setD] = useState<{ insights: BInsight[]; news: NewsItem[]; scanned: number; partial: boolean } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [reads, setReads] = useState<Record<string, ReadState>>({});

  useEffect(() => {
    document.title = "Solana AI briefing | Talons Compass";
    let alive = true;
    fetch("/api/insights?feed=solana").then(async (r) => {
      const x = await r.json();
      if (!alive) return;
      if (!r.ok) {
        setError(x.missingKey ? "The CoinGecko API key is missing. Add COINGECKO_API_KEY to the server environment and redeploy." : `Couldn't load the briefing: ${x.error || "request failed"}.`);
        setState("error"); return;
      }
      setD(x); setState("ready");
      // Compass reads for the Solana tokens the insights mention
      const mints: string[] = [];
      for (const i of x.insights as BInsight[]) for (const c of i.related) if (c.solana && c.mint && !mints.includes(c.mint)) mints.push(c.mint);
      const pick = mints.slice(0, READ_LIMIT);
      setReads(Object.fromEntries(pick.map((m) => [m, "loading" as ReadState])));
      for (const m of pick) {
        (async () => {
          try {
            const u = await (await fetch(`/api/universe?mint=${m}`)).json();
            const t = u.tokens?.[0];
            if (!t) { if (alive) setReads((p) => ({ ...p, [m]: "none" })); return; }
            const rr = await fetch(`/api/direction?pool=${t.address}&mint=${m}`);
            const dd = rr.ok ? await rr.json() : null;
            if (alive) setReads((p) => ({ ...p, [m]: dd?.overall?.tfAvailable ? dd : "none" }));
          } catch { if (alive) setReads((p) => ({ ...p, [m]: "none" })); }
        })();
      }
    }).catch(() => { if (alive) { setError("Couldn't reach the server. Check your connection and reload."); setState("error"); } });
    return () => { alive = false; };
  }, []);

  const read = Object.values(reads).filter((r): r is DirResult => typeof r === "object");
  const up = read.filter((r) => r.overall.dir === "bullish").length;
  const down = read.filter((r) => r.overall.dir === "bearish").length;
  const latest = d?.insights[0]?.postedAt;

  return (
    <>
      <section className="tr-head">
        <h1>{d && d.insights.length ? `What's happening on Solana: ${d.insights.length} AI insights` : "What's happening on Solana"}</h1>
        <p>
          CoinGecko&apos;s AI-written insights about SOL and tokens that live on Solana, with the Compass read on every token they mention, next to the latest
          Solana news. One place to see what is moving and what the strategies think of it.
        </p>
        {d && (
          <div className="tr-stats num">
            <div><span>Insights</span><b>{d.insights.length}</b></div>
            <div><span>Latest</span><b>{latest ? ago(latest) : "-"}</b></div>
            <div><span>Tokens mentioned, read</span><b>{read.length}</b></div>
            {read.length > 0 && <div><span>Their Compass reads</span><b><span className="up">{up} Buy</span> <span className="down">{down} Sell</span></b></div>}
            <div><span>News stories</span><b>{d.news.length}</b></div>
          </div>
        )}
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Loading CoinGecko AI insights and Solana news</div>}

      {state === "ready" && d && (
        <div className="br-grid">
          <section>
            <h2 className="tr-h2">AI insights</h2>
            {d.insights.length === 0 && (
              <p className="faint">
                None of CoinGecko&apos;s latest {d.scanned} insights mention SOL or a Solana token right now. Check back later, or open a token page for its own
                insights.
              </p>
            )}
            <ul className="br-list">
              {d.insights.map((i, k) => (
                <li key={k} className="br-card">
                  <div className="br-meta faint">AI insight by CoinGecko, {ago(i.postedAt)}</div>
                  <h3>{i.title}</h3>
                  {i.description && <p>{i.description}</p>}
                  {i.related.length > 0 && (
                    <div className="br-tokens">
                      {i.related.map((c) => {
                        const r = c.mint ? reads[c.mint] : undefined;
                        const inner = (
                          <>
                            <b>{c.symbol}</b>
                            {typeof r === "object" && <span style={{ color: CALL[r.overall.dir].color }}>{callLabel(r)}</span>}
                            {r === "loading" && <span className="faint">reading</span>}
                          </>
                        );
                        return c.solana && c.mint
                          ? <Link key={c.id} href={`/token/${c.mint}`} className="br-chip">{inner}</Link>
                          : <span key={c.id} className="br-chip br-chip-off" title="Not a Solana token">{inner}</span>;
                      })}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
          <aside>
            <h2 className="tr-h2">Solana news</h2>
            {d.news.length === 0 && <p className="faint">No Solana news right now.</p>}
            <ul className="ins-list">
              {d.news.map((n, k) => (
                <li key={k}>
                  <a href={n.url} target="_blank" rel="noopener noreferrer nofollow"><b>{n.title}</b></a>
                  <span className="faint">{[n.source, ago(n.postedAt)].filter(Boolean).join(", ")}</span>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}
      {state === "ready" && <p className="faint tr-note">Insights and news: CoinGecko. Insights are written by AI and can be wrong; Compass reads come from 270+ strategies on CoinGecko onchain data. Not financial advice.</p>}
    </>
  );
}
