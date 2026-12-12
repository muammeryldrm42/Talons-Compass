"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CompassDial } from "@/components/Compass";
import { TokenLogo } from "@/components/TokenLogo";
import { Spark } from "@/components/Spark";

interface Mover { symbol: string; mint: string; image: string | null; change: number; call: string | null; dir: string | null }
interface Daily {
  date: string; headline: string;
  sol: { price: number; change24h: number; read: any; call: string | null } | null;
  sectors: { id: string; label: string; avg: number; dir: string; read: number; top: { symbol: string; mint: string; call: string | null } | null }[];
  lean: { up: number; down: number; total: number; dir: string };
  gainers: Mover[]; losers: Mover[];
  stables: { onSolana: number; d1: number; d7: number; d30: number; movers: { symbol: string; d7: number }[] } | null;
  treasuries: { sol: number; valueUsd: number; companies: number; knownCount: number; knownPnlUsd: number | null; knownPnlPct: number | null; biggest: { name: string; sol: number } | null } | null;
  insights: { title: string; description: string; tokens: { symbol: string; mint: string }[] }[];
  mood: { value: number; sentiment: string; dir: string; weekAgo: { value: number; sentiment: string } | null; series: number[] } | null;
  lines: { id: string; text: string }[];
  thread: string[];
}

const LABEL: Record<string, string> = { bullish: "Buy", bearish: "Sell", neutral: "Neutral" };
const usd = (n: number) => { const a = Math.abs(n), s = n < 0 ? "-" : ""; return a >= 1e9 ? `${s}$${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${s}$${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${s}$${(a / 1e3).toFixed(0)}K` : `${s}$${a.toFixed(0)}`; };
const signed = (n: number) => `${n >= 0 ? "+" : "-"}${usd(Math.abs(n))}`;
const pct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(Math.abs(n) >= 10 ? 0 : 1)}%`;
const dirCls = (d: string | null) => (d === "bullish" ? "up" : d === "bearish" ? "down" : "muted");

export default function DailyPage() {
  const [d, setD] = useState<Daily | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    document.title = "Compass Daily | Talons Compass";
    fetch("/api/daily").then(async (r) => {
      const x = await r.json();
      if (!r.ok) { setError(x.error || "request failed"); setState("error"); return; }
      setD(x); setState("ready");
    }).catch(() => { setError("Couldn't reach the server. Check your connection and reload."); setState("error"); });
  }, []);

  const day = d ? new Date(d.date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : "";
  const time = d ? new Date(d.date).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC", hour12: false }) : "";
  const score = d?.sectors.length ? d.sectors.reduce((a, s) => a + s.avg, 0) / d.sectors.length : d?.sol?.read?.score ?? 0;

  const copyThread = () => {
    if (!d) return;
    navigator.clipboard?.writeText(d.thread.map((t, i) => `${i + 1}/${d.thread.length}\n${t}`).join("\n\n")).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => {});
  };
  const postX = () => { if (d) window.open(`https://x.com/intent/post?text=${encodeURIComponent(d.thread[0])}`, "_blank", "noopener,noreferrer"); };

  const downloadImage = () => {
    if (!d) return;
    const cs = getComputedStyle(document.documentElement);
    const v = (k: string, f: string) => cs.getPropertyValue(k).trim() || f;
    const paper = v("--paper", "#e8edf1"), ink = v("--ink", "#142a3e"), ink2 = v("--ink-2", "#4a5f73"), sheet = v("--sheet", "#f6f8fa"), rule = v("--rule", "#cfd8e0");
    const buy = v("--buy", "#0c7f62"), sell = v("--sell", "#c03548"), brass = v("--brass", "#a87a2a");
    const W = 1200, H = 675, sc = 2;
    const c = document.createElement("canvas"); c.width = W * sc; c.height = H * sc;
    const g = c.getContext("2d")!; g.scale(sc, sc);
    g.fillStyle = paper; g.fillRect(0, 0, W, H);
    g.fillStyle = brass; g.fillRect(0, 0, W, 8);
    g.fillStyle = ink2; g.font = "600 20px 'IBM Plex Sans', system-ui, sans-serif"; g.fillText(`Compass Daily, ${day}`, 60, 70);
    g.fillStyle = ink; g.font = "800 46px 'Bricolage Grotesque', system-ui, sans-serif";
    // wrap headline
    const words = d.headline.split(" "); let line = "", y = 130;
    for (const w of words) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width > W - 120) { g.fillText(line, 60, y); y += 56; line = w; } else line = t; }
    g.fillText(line, 60, y);
    const boxes: { k: string; v: string; col: string }[] = [];
    if (d.sol) boxes.push({ k: "SOL", v: d.sol.call ? `${d.sol.call}` : `$${d.sol.price.toFixed(2)}`, col: d.sol.read?.dir === "bullish" ? buy : d.sol.read?.dir === "bearish" ? sell : ink });
    if (d.sectors.length) boxes.push({ k: "Sectors", v: `${d.lean.up} Buy, ${d.lean.down} Sell`, col: ink });
    if (d.mood) boxes.push({ k: "Fear & Greed", v: `${d.mood.value} ${d.mood.sentiment}`, col: d.mood.dir === "greed" ? buy : d.mood.dir === "fear" ? sell : ink });
    if (d.stables) boxes.push({ k: "Stablecoins, 7 days", v: signed(d.stables.d7), col: d.stables.d7 >= 0 ? buy : sell });
    if (d.treasuries?.knownPnlPct != null) boxes.push({ k: "SOL treasuries", v: `${pct(d.treasuries.knownPnlPct)}`, col: d.treasuries.knownPnlPct >= 0 ? buy : sell });
    if (d.gainers[0]) boxes.push({ k: "Top gainer", v: `${d.gainers[0].symbol} ${pct(d.gainers[0].change)}`, col: buy });
    const n = Math.min(4, boxes.length), bw = (W - 120 - (n - 1) * 20) / Math.max(1, n), by = y + 70;
    boxes.slice(0, 4).forEach((b, i) => {
      const x = 60 + i * (bw + 20);
      g.fillStyle = sheet; g.fillRect(x, by, bw, 150); g.strokeStyle = rule; g.lineWidth = 1; g.strokeRect(x + 0.5, by + 0.5, bw - 1, 149);
      g.fillStyle = ink2; g.font = "500 18px 'IBM Plex Sans', system-ui, sans-serif"; g.fillText(b.k, x + 22, by + 42);
      g.fillStyle = b.col; g.font = "800 34px 'Bricolage Grotesque', system-ui, sans-serif";
      let val = b.v; while (g.measureText(val).width > bw - 44 && val.length > 4) val = val.slice(0, -2);
      g.fillText(val, x + 22, by + 100);
    });
    const extra = d.lines.filter((l) => l.id === "movers" || l.id === "sectors").map((l) => l.text);
    g.fillStyle = ink2; g.font = "500 21px 'IBM Plex Sans', system-ui, sans-serif";
    let ly = by + 200;
    for (const txt of extra) {
      let ln = "";
      for (const w of txt.split(" ")) { const t = ln ? `${ln} ${w}` : w; if (g.measureText(t).width > W - 120) { if (ly < H - 90) g.fillText(ln, 60, ly); ly += 30; ln = w; } else ln = t; }
      if (ly < H - 90) g.fillText(ln, 60, ly); ly += 38;
    }
    g.fillStyle = ink2; g.font = "500 18px 'IBM Plex Sans', system-ui, sans-serif";
    g.fillText("Data by CoinGecko API. Reads from 270+ trading strategies. Not financial advice.", 60, H - 50);
    g.textAlign = "right"; g.fillStyle = ink; g.font = "700 18px 'IBM Plex Sans', system-ui, sans-serif"; g.fillText(`${location.host}/daily`, W - 60, H - 50);
    const a = document.createElement("a"); a.download = `compass-daily-${d.date.slice(0, 10)}.png`; a.href = c.toDataURL("image/png"); a.click();
  };

  return (
    <>
      <section className="hero">
        <CompassDial score={score} active={state === "ready"} />
        <div>
          <div className="dl-date">{state === "ready" ? `Compass Daily, ${day}, ${time} UTC` : "Compass Daily"}</div>
          <h1>{d ? d.headline : "Writing today's report"}</h1>
          {d && (
            <ul className="dl-lines">
              {d.lines.map((l) => <li key={l.id}>{l.text}</li>)}
            </ul>
          )}
          {d && (
            <div className="dl-actions">
              <button className="btn btn-ink" onClick={copyThread}>{copied ? "Thread copied" : "Copy X thread"}</button>
              <button className="btn" onClick={postX}>Post on X</button>
              <button className="btn" onClick={downloadImage}>Download image</button>
            </div>
          )}
        </div>
      </section>

      {state === "loading" && <div className="status loading">Reading sectors, movers, stablecoins, treasuries and news</div>}
      {state === "error" && <div className="banner" role="alert">Couldn&apos;t write today&apos;s report: {error}</div>}

      {d && (
        <div className="dl-grid">
          {d.sectors.length > 0 && (
            <section className="dl-card">
              <h2 className="tr-h2">Sectors</h2>
              <ul className="dl-bars">
                {[...d.sectors].sort((a, b) => b.avg - a.avg).map((s) => (
                  <li key={s.id}>
                    <span className="dl-bl">{s.label}</span>
                    <span className="dl-track" aria-hidden="true"><i className={s.avg >= 0 ? "dl-pos" : "dl-neg"} style={{ width: `${Math.min(50, Math.abs(s.avg) * 50 / 0.6)}%`, [s.avg >= 0 ? "left" : "right"]: "50%" } as React.CSSProperties} /></span>
                    <span className={`dl-bv num ${dirCls(s.dir)}`}>{LABEL[s.dir]} {s.avg >= 0 ? "+" : ""}{s.avg.toFixed(2)}</span>
                  </li>
                ))}
              </ul>
              <Link href="/sectors" className="dl-more">Open sectors</Link>
            </section>
          )}

          {(d.gainers.length > 0 || d.losers.length > 0) && (
            <section className="dl-card">
              <h2 className="tr-h2">Movers, and what Compass says</h2>
              <div className="dl-two">
                {[{ t: "Gainers", l: d.gainers }, { t: "Losers", l: d.losers }].map((col) => (
                  <div key={col.t}>
                    <h3 className="sm-h3">{col.t}</h3>
                    <ul className="sm-list">
                      {col.l.map((m) => (
                        <li key={m.mint}>
                          <Link href={`/token/${m.mint}`} className="dl-tok"><TokenLogo src={m.image} symbol={m.symbol} size={20} /><b>{m.symbol}</b></Link>
                          <span className="sm-r"><span className={`num ${m.change >= 0 ? "up" : "down"}`}>{pct(m.change)}</span>{m.call && <span className={`sm-read ${dirCls(m.dir)}`}>{m.call}</span>}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {d.mood && (
            <section className="dl-card">
              <h2 className="tr-h2">Market mood</h2>
              <div className="tr-stats num">
                <div><span>Fear &amp; Greed today</span><b className={d.mood.dir === "greed" ? "up" : d.mood.dir === "fear" ? "down" : ""}>{d.mood.value} {d.mood.sentiment}</b></div>
                {d.mood.weekAgo && <div><span>A week ago</span><b>{d.mood.weekAgo.value} {d.mood.weekAgo.sentiment}</b></div>}
              </div>
              {d.mood.series.length > 1 && (
                <div className="dl-mood"><Spark values={d.mood.series} up={d.mood.series[d.mood.series.length - 1] >= d.mood.series[0]} label={`Fear and Greed Index over the last ${d.mood.series.length} days`} /><span className="faint">Last {d.mood.series.length} days</span></div>
              )}
              <p className="dl-note">0 is extreme fear, 100 extreme greed. It measures the whole crypto market, not only Solana.</p>
            </section>
          )}

          {d.stables && (
            <section className="dl-card">
              <h2 className="tr-h2">Stablecoin flows</h2>
              <div className="tr-stats num">
                <div><span>7 days</span><b className={d.stables.d7 >= 0 ? "up" : "down"}>{signed(d.stables.d7)}</b></div>
                <div><span>24 hours</span><b className={d.stables.d1 >= 0 ? "up" : "down"}>{signed(d.stables.d1)}</b></div>
                <div><span>On Solana</span><b>{usd(d.stables.onSolana)}</b></div>
              </div>
              {d.stables.movers.length > 0 && <p className="dl-note">Biggest moves: {d.stables.movers.map((m) => `${m.symbol} ${signed(m.d7)}`).join(", ")}.</p>}
              <Link href="/stablecoins" className="dl-more">Open stablecoin flows</Link>
            </section>
          )}

          {d.treasuries && (
            <section className="dl-card">
              <h2 className="tr-h2">SOL treasuries</h2>
              <div className="tr-stats num">
                <div><span>SOL held</span><b>{(d.treasuries.sol / 1e6).toFixed(1)}M</b></div>
                <div><span>Worth</span><b>{usd(d.treasuries.valueUsd)}</b></div>
                {d.treasuries.knownPnlPct !== null && <div><span>Disclosed buyers</span><b className={d.treasuries.knownPnlPct >= 0 ? "up" : "down"}>{pct(d.treasuries.knownPnlPct)}</b></div>}
              </div>
              {d.treasuries.biggest && <p className="dl-note">Largest holder: {d.treasuries.biggest.name}, {(d.treasuries.biggest.sol / 1e6).toFixed(2)}M SOL.</p>}
              <Link href="/treasuries" className="dl-more">Open SOL treasuries</Link>
            </section>
          )}

          {d.insights.length > 0 && (
            <section className="dl-card dl-wide">
              <h2 className="tr-h2">AI insights by CoinGecko</h2>
              <ul className="ins-list">
                {d.insights.map((i, k) => (
                  <li key={k}>
                    <b>{i.title}</b>
                    {i.description && <p>{i.description}</p>}
                    {i.tokens.length > 0 && <div className="br-tokens">{i.tokens.map((t) => <Link key={t.mint} href={`/token/${t.mint}`} className="br-chip"><b>{t.symbol}</b></Link>)}</div>}
                  </li>
                ))}
              </ul>
              <Link href="/briefing" className="dl-more">Open the Solana AI briefing</Link>
            </section>
          )}

          <section className="dl-card dl-wide">
            <h2 className="tr-h2">Today&apos;s thread</h2>
            <ol className="dl-thread">
              {d.thread.map((t, i) => (
                <li key={i}><pre>{t}</pre><span className="faint num">{t.length}/280</span></li>
              ))}
            </ol>
          </section>
        </div>
      )}
      {d && <p className="faint tr-note">Written by rules from live data, refreshed every 30 minutes. Data by CoinGecko API, including the Fear &amp; Greed Index; stablecoin supply by DefiLlama. AI insights are written by CoinGecko&apos;s AI. Not financial advice.</p>}
    </>
  );
}
