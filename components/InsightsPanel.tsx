"use client";
import { useEffect, useState } from "react";

export interface Insight { title: string; description: string; coins: string[]; postedAt: string | null }
export interface NewsItem { title: string; url: string; image: string | null; author: string; source: string; type: string; coins: string[]; postedAt: string | null }

export function ago(iso: string | null): string {
  if (!iso) return "";
  const m = (Date.now() - new Date(iso).getTime()) / 60000;
  if (!Number.isFinite(m) || m < 0) return "";
  if (m < 60) return `${Math.max(1, Math.round(m))}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  if (m < 60 * 24 * 60) return `${Math.round(m / 1440)}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// Token page: CoinGecko's AI insights and news for this token
export function InsightsPanel({ mint, symbol }: { mint: string; symbol: string }) {
  const [d, setD] = useState<{ coinId: string | null; insights: Insight[]; news: NewsItem[]; partial?: boolean } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let alive = true;
    setState("loading"); setD(null);
    fetch(`/api/insights?mint=${mint}`).then(async (r) => {
      const x = await r.json();
      if (!alive) return;
      if (!r.ok) { setState("error"); return; }
      setD(x); setState("ready");
    }).catch(() => { if (alive) setState("error"); });
    return () => { alive = false; };
  }, [mint]);

  return (
    <section className="ins" aria-labelledby="ins-h">
      <h2 id="ins-h" className="safety-h">What&apos;s happening with {symbol}</h2>
      {state === "loading" && <p className="muted loading">Loading CoinGecko AI insights and news</p>}
      {state === "error" && <p className="muted">Couldn&apos;t load insights and news right now.</p>}
      {state === "ready" && d && !d.coinId && <p className="muted">{symbol} isn&apos;t listed on CoinGecko yet, so there are no AI insights or news for it.</p>}
      {state === "ready" && d && d.coinId && d.insights.length === 0 && d.news.length === 0 && (
        <p className="muted">{d.partial ? "Insights and news couldn't be loaded right now." : `CoinGecko has no AI insights or news on ${symbol} yet.`}</p>
      )}
      {state === "ready" && d && (d.insights.length > 0 || d.news.length > 0) && (
        <div className="ins-grid">
          {d.insights.length > 0 && (
            <div>
              <h3 className="sm-h3">AI insights by CoinGecko</h3>
              <ul className="ins-list">
                {d.insights.slice(0, 5).map((i, k) => (
                  <li key={k}>
                    <b>{i.title}</b>
                    {i.description && <p>{i.description}</p>}
                    <span className="faint">{ago(i.postedAt)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {d.news.length > 0 && (
            <div>
              <h3 className="sm-h3">News and guides</h3>
              <ul className="ins-list">
                {d.news.slice(0, 6).map((n, k) => (
                  <li key={k}>
                    <a href={n.url} target="_blank" rel="noopener noreferrer nofollow"><b>{n.title}</b></a>
                    <span className="faint">{[n.type === "guide" ? "Guide" : null, n.source, ago(n.postedAt)].filter(Boolean).join(", ")}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
