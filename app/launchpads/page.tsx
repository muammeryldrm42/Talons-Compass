"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { TokenLogo } from "@/components/TokenLogo";

interface Tok { symbol: string; mint: string; image: string | null; change24h: number; volume24h: number; liquidity?: number }
interface Lp {
  id: string; name: string; note: string; perHour: number | null; lastLaunchMin: number | null; paceWindowMin?: number | null; share: number;
  today: { counted: number; capped: boolean; volume: number; up: number; best: Tok | null; top: Tok[] };
  life: { sample: number; alive: number | null; graduated: number | null; ageH: number | null; behind?: boolean };
}
interface Resp { launchpads: Lp[]; totalVolume: number; aliveRule: number; paceLive?: boolean; at: string }

const usd = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(0)}K` : `$${n.toFixed(0)}`);
const pct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(Math.abs(n) >= 100 ? 0 : 1)}%`;
const ago = (m: number | null) => (m === null ? "-" : m < 1 ? "under a minute ago" : m < 60 ? `${Math.round(m)} min ago` : m < 48 * 60 ? `${(m / 60).toFixed(1)} h ago` : m < 60 * 24 * 60 ? `${Math.round(m / 1440)} days ago` : m < 365 * 24 * 60 ? "months ago" : "over a year ago");
const lastLine = (l: { lastLaunchMin: number | null; paceWindowMin?: number | null }) =>
  l.lastLaunchMin !== null ? `last one ${ago(l.lastLaunchMin)}` : l.paceWindowMin ? `none in the last ${l.paceWindowMin} min` : "last one: not known";
const pace = (p: number | null) => (p === null ? "-" : p >= 10 ? `${Math.round(p).toLocaleString("en-US")} an hour` : p >= 1 ? `${p.toFixed(1)} an hour` : `${(p * 24).toFixed(1)} a day`);

export default function LaunchpadsPage() {
  const [d, setD] = useState<Resp | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = "Launchpads | Talons Compass";
    fetch("/api/launchpads").then(async (r) => {
      const x = await r.json();
      if (!r.ok) { setError(x.error || "request failed"); setState("error"); return; }
      setD(x); setState("ready");
    }).catch(() => { setError("Couldn't reach the server. Check your connection and reload."); setState("error"); });
  }, []);

  const lead = d?.launchpads[0];
  const lives = d?.launchpads.filter((l) => l.life.alive !== null && l.life.sample >= 10) || [];
  const hardiest = [...lives].sort((a, b) => b.life.alive! / b.life.sample - a.life.alive! / a.life.sample)[0];

  return (
    <>
      <section className="tr-head">
        <h1>{lead ? `${lead.name} took ${lead.share.toFixed(0)}% of today's launchpad volume on Solana` : "Which Solana launchpad is winning today"}</h1>
        <p>
          {hardiest ? `${hardiest.name} launches last best: ${Math.round((hardiest.life.alive! / hardiest.life.sample) * 100)}% of tokens it launched a day ago still traded in the last hour. ` : ""}
          Pump.fun, LetsBonk, StonkFun, Bags.fm, Meteora DBC and Moonshot compared on how fast tokens launch, how much today&apos;s launches trade, the best launch of the day,
          and how many tokens are still alive a day later.
        </p>
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Reading every launchpad&apos;s newest pools</div>}

      {d && (
        <>
          {d.paceLive === false && <div className="banner" role="status">Launch pace is not shown for now: CoinGecko&apos;s feed of the newest Solana pools didn&apos;t answer. It is asked again within a minute.</div>}
          <ul className="lp-list">
            {d.launchpads.map((l) => {
              const alivePct = l.life.alive !== null && l.life.sample ? Math.round((l.life.alive / l.life.sample) * 100) : null;
              return (
                <li key={l.id} className="lp-card">
                  <div className="lp-head">
                    <div><h2>{l.name}</h2><p className="faint">{l.note}</p></div>
                    <div className="lp-share num"><b>{l.share.toFixed(0)}%</b><span>of today&apos;s volume</span></div>
                  </div>
                  <div className="lp-bar" aria-hidden="true"><span style={{ width: `${Math.max(1, l.share)}%` }} /></div>

                  <dl className="lp-stats num">
                    <div><dt>Launch pace</dt><dd>{pace(l.perHour)}</dd><dd className="faint">{lastLine(l)}</dd></div>
                    <div><dt>Today&apos;s launches traded</dt><dd>{usd(l.today.volume)}</dd><dd className="faint">{l.today.capped ? "busiest 40 launches" : `${l.today.counted} launches`}, {l.today.up} up</dd></div>
                    <div>
                      <dt>Alive after a day</dt>
                      <dd className={alivePct === null ? "" : alivePct >= 30 ? "up" : alivePct < 10 ? "down" : ""}>{alivePct === null ? "-" : `${alivePct}%`}</dd>
                      <dd className="faint">{l.life.behind ? "CoinGecko's list of day-old launches is behind right now" : l.life.sample ? `${l.life.alive ?? "?"} of ${l.life.sample} launched ${l.life.ageH ? `${Math.round(l.life.ageH)}h` : "a day"} ago` : "no launches a day ago"}{l.life.graduated !== null ? `, ${l.life.graduated} graduated` : ""}</dd>
                    </div>
                  </dl>

                  {l.today.best && (
                    <Link href={`/token/${l.today.best.mint}`} className="lp-best">
                      <span className="faint">Best launch today</span>
                      <TokenLogo src={l.today.best.image} symbol={l.today.best.symbol} size={22} />
                      <b>{l.today.best.symbol}</b>
                      <span className={l.today.best.change24h >= 0 ? "up" : "down"}>{pct(l.today.best.change24h)}</span>
                      <span className="faint">{usd(l.today.best.liquidity || 0)} liquidity</span>
                    </Link>
                  )}

                  {l.today.top.length > 0 && (
                    <div className="lp-top">
                      <span className="faint">Most traded launches today</span>
                      <ul>
                        {l.today.top.map((t) => (
                          <li key={t.mint}>
                            <Link href={`/token/${t.mint}`} className="tok-link"><TokenLogo src={t.image} symbol={t.symbol} size={16} /> {t.symbol}</Link>
                            <span className="num faint">{usd(t.volume24h)}</span>
                            <span className={`num ${t.change24h >= 0 ? "up" : "down"}`}>{pct(t.change24h)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="faint fr-foot">
            Volume counts the busiest 40 tokens each launchpad launched in the last 24 hours, trading on the launchpad itself, with fake-volume and
            honeypot-like pools left out; after graduation a token&apos;s trading moves to other DEXes. Launch pace comes from the spread of the 20 newest
            launches. &ldquo;Alive after a day&rdquo; checks up to 30 tokens launched just over 24 hours ago: a token counts if its busiest pool on any DEX traded
            ${d.aliveRule} or more in the last hour. Updated {new Date(d.at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}. Data by CoinGecko API. Not financial advice.
          </p>
        </>
      )}
    </>
  );
}
