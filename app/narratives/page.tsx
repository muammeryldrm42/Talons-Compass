"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Narrative } from "@/lib/narratives";
import { fmtUsd, fmtPct } from "@/lib/format";
import { TokenLogo } from "@/components/TokenLogo";
import { MiniNeedle } from "@/components/Compass";
import { CALL } from "@/components/Reads";

type Sort = "h24" | "h1" | "volume";
interface NRead { status: "loading" | "done" | "error"; avg?: number; dir?: "bullish" | "bearish" | "neutral"; buy?: number; sell?: number; read?: number; calls?: Record<string, { dir: string; strong: boolean }> }

const READ_TOP = 8;
const dirOf = (s: number) => (s >= 0.15 ? "bullish" : s <= -0.15 ? "bearish" : "neutral") as "bullish" | "bearish" | "neutral";
const chg = (n: number | null) => (n === null ? "-" : `${n >= 0 ? "+" : ""}${Math.abs(n) >= 100 ? n.toFixed(0) : n.toFixed(1)}%`);
const chgCls = (n: number | null) => (n === null ? "faint" : n > 0 ? "up" : n < 0 ? "down" : "muted");

export default function NarrativesPage() {
  const [list, setList] = useState<Narrative[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [sort, setSort] = useState<Sort>("h24");
  const [reads, setReads] = useState<Record<string, NRead>>({});

  useEffect(() => {
    document.title = "Narratives | Talons Compass";
    let alive = true;
    fetch("/api/narratives").then(async (r) => {
      const d = await r.json();
      if (!alive) return;
      if (!r.ok) {
        setError(d.missingKey ? "The CoinGecko API key is missing. Add COINGECKO_API_KEY to the server environment and redeploy."
          : `Couldn't load narratives: ${d.error || "request failed"}.`);
        setState("error"); return;
      }
      const items: Narrative[] = d.narratives || [];
      setList(items); setState("ready");
      // Compass reads for the hottest narratives, three at a time
      const queue = items.slice(0, READ_TOP).map((n) => n.id);
      setReads(Object.fromEntries(queue.map((id) => [id, { status: "loading" } as NRead])));
      let k = 0;
      const worker = async () => {
        while (k < queue.length) {
          const id = queue[k++];
          try {
            const x = await (await fetch(`/api/narratives?id=${id}`)).json();
            const rs = (x.tokens || []).map((t: any) => ({ t, r: x.reads?.[t.address] })).filter((y: any) => y.r?.overall?.tfAvailable);
            if (!rs.length) { if (alive) setReads((p) => ({ ...p, [id]: { status: "error" } })); continue; }
            const avg = Math.round((rs.reduce((a: number, y: any) => a + y.r.overall.score, 0) / rs.length) * 100) / 100; // decide on the shown value
            const calls: NRead["calls"] = {};
            for (const y of rs) calls[y.t.mint] = { dir: y.r.overall.dir, strong: y.r.overall.strong };
            if (alive) setReads((p) => ({ ...p, [id]: { status: "done", avg, dir: dirOf(avg), read: rs.length, buy: rs.filter((y: any) => y.r.overall.dir === "bullish").length, sell: rs.filter((y: any) => y.r.overall.dir === "bearish").length, calls } }));
          } catch { if (alive) setReads((p) => ({ ...p, [id]: { status: "error" } })); }
        }
      };
      Promise.all([worker(), worker(), worker()]);
    }).catch(() => { if (alive) { setError("Couldn't reach the server. Check your connection and reload."); setState("error"); } });
    return () => { alive = false; };
  }, []);

  const rows = useMemo(() => {
    const v = (n: Narrative) => (sort === "volume" ? n.solana.volume : sort === "h1" ? n.change.h1 : n.change.h24) ?? -1e12;
    return [...list].sort((a, b) => v(b) - v(a));
  }, [list, sort]);

  const hottest = [...list].filter((n) => n.change.h24 !== null).sort((a, b) => b.change.h24! - a.change.h24!)[0];
  const done = Object.values(reads).filter((r) => r.status === "done");
  const headline = hottest
    ? `Hottest narrative on Solana: ${hottest.name}, volume ${chg(hottest.change.h24)} in 24 hours`
    : "Which stories is the Solana market trading today?";

  return (
    <>
      <section className="tr-head">
        <h1>{headline}</h1>
        <p>
          CoinGecko groups DEX tokens into narratives: AI agents, cat and dog coins, political coins, launchpads and more. Here are the ones trading on
          Solana, ranked by how fast their volume is growing, with the Compass read on their biggest Solana tokens.
        </p>
        {state === "ready" && (
          <div className="tr-stats num">
            <div><span>Narratives on Solana</span><b>{list.length}</b></div>
            <div><span>Volume rising</span><b className="up">{list.filter((n) => (n.change.h24 ?? 0) > 0).length}</b></div>
            <div><span>Volume falling</span><b className="down">{list.filter((n) => (n.change.h24 ?? 0) < 0).length}</b></div>
            {done.length > 0 && <div><span>Top {READ_TOP}, Compass reads</span><b><span className="up">{done.filter((r) => r.dir === "bullish").length} Buy</span> <span className="down">{done.filter((r) => r.dir === "bearish").length} Sell</span></b></div>}
          </div>
        )}
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Reading CoinGecko narratives and finding their Solana pools</div>}
      {state === "ready" && list.length === 0 && <div className="sheet empty">No narrative has enough Solana pools right now.</div>}

      {list.length > 0 && (
        <>
          <div className="map-controls">
            <div className="seg" role="group" aria-label="Sort narratives">
              <button className={sort === "h24" ? "on" : ""} onClick={() => setSort("h24")}>Heating up (24h)</button>
              <button className={sort === "h1" ? "on" : ""} onClick={() => setSort("h1")}>Last hour</button>
              <button className={sort === "volume" ? "on" : ""} onClick={() => setSort("volume")}>Solana volume</button>
            </div>
          </div>
          <div className="nr-list">
            {rows.map((n, i) => {
              const r = reads[n.id];
              const call = r?.status === "done" && r.dir ? CALL[r.dir] : null;
              return (
                <section key={n.id} className="nr-card" aria-labelledby={`nr-${n.id}`}>
                  <div className="nr-head">
                    <div className="nr-title">
                      <span className="faint nr-rank num">{i + 1}</span>
                      <div>
                        <h2 id={`nr-${n.id}`}>{n.name}</h2>
                        {n.description && <p className="faint">{n.description}</p>}
                      </div>
                    </div>
                    <div className="nr-read">
                      {r?.status === "loading" && <span className="faint loading">Reading</span>}
                      {call && r?.avg !== undefined && (
                        <>
                          <MiniNeedle score={r.avg} color={call.color} />
                          <span className={`call ${call.cls}`}>{call.label} <span className="call-pct num">{r.avg >= 0 ? "+" : ""}{r.avg.toFixed(2)}</span></span>
                        </>
                      )}
                      {!r && <span className="faint">Read on the top {READ_TOP}</span>}
                    </div>
                  </div>
                  <div className="nr-stats num">
                    <div><span>Volume 1h</span><b className={chgCls(n.change.h1)}>{chg(n.change.h1)}</b></div>
                    <div><span>6h</span><b className={chgCls(n.change.h6)}>{chg(n.change.h6)}</b></div>
                    <div><span>24h</span><b className={chgCls(n.change.h24)}>{chg(n.change.h24)}</b></div>
                    <div><span>24h volume, all chains</span><b>{n.volume24h !== null ? fmtUsd(n.volume24h) : "-"}</b></div>
                    <div><span>On Solana</span><b>{fmtUsd(n.solana.volume)}{n.solana.share !== null && <span className="faint"> {n.solana.share.toFixed(0)}% of top pools</span>}</b></div>
                  </div>
                  <div className="br-tokens">
                    {n.solana.tokens.map((t) => {
                      const c = r?.calls?.[t.mint];
                      return (
                        <Link key={t.mint} href={`/token/${t.mint}`} className="br-chip nr-chip">
                          <TokenLogo src={t.image} symbol={t.symbol} size={18} />
                          <b>{t.symbol}</b>
                          <span className={t.change24h >= 0 ? "up" : "down"}>{fmtPct(t.change24h)}</span>
                          {c && <span style={{ color: CALL[c.dir as "bullish" | "bearish" | "neutral"].color }}>{c.strong ? `Strong ${CALL[c.dir as "bullish"].label.toLowerCase()}` : CALL[c.dir as "bullish"].label}</span>}
                        </Link>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
          <p className="faint tr-note">
            Narratives and their volume change are CoinGecko onchain categories, measured across every chain. The Solana figures come from each
            category&apos;s busiest pools that trade on Solana; high risk pools and stablecoins are left out. A narrative&apos;s read is the average of its top
            Solana tokens, with the same ±0.15 cut-off for Buy and Sell.
          </p>
        </>
      )}
    </>
  );
}
