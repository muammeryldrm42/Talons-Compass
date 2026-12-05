"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { Dir } from "@/lib/direction";
import { Token, fmtPct } from "@/lib/format";
import { SECTORS, Sector } from "@/lib/sectors";
import { CompassDial, MiniNeedle } from "@/components/Compass";
import { TokenLogo } from "@/components/TokenLogo";
import { CALL, DirResult } from "@/components/Reads";

type SectorState =
  | { status: "loading" }
  | { status: "error"; error: string; missingKey?: boolean }
  | { status: "done"; tokens: Token[]; reads: Record<string, DirResult | { error: string }>; at: string };

const THRESHOLD = 0.15;
const dirOf = (s: number): Dir => (s >= THRESHOLD ? "bullish" : s <= -THRESHOLD ? "bearish" : "neutral");
const isRead = (r: any): r is DirResult => !!r && !r.error && r.overall?.tfAvailable > 0;

function sectorStats(s: SectorState) {
  if (s.status !== "done") return null;
  const items = s.tokens.map((t) => ({ t, r: s.reads[t.address] })).filter((x) => isRead(x.r)) as { t: Token; r: DirResult }[];
  if (!items.length) return { items, avg: 0, dir: "neutral" as Dir, counts: { bullish: 0, bearish: 0, neutral: 0 } };
  const counts: Record<Dir, number> = { bullish: 0, bearish: 0, neutral: 0 };
  items.forEach((x) => counts[x.r.overall.dir]++);
  const avg = items.reduce((a, x) => a + x.r.overall.score, 0) / items.length;
  return { items, avg, dir: dirOf(avg), counts };
}

export default function SectorsPage() {
  const [state, setState] = useState<Record<string, SectorState>>(() => Object.fromEntries(SECTORS.map((s) => [s.id, { status: "loading" }])));

  useEffect(() => {
    document.title = "Sectors | Talons Compass";
    let alive = true;
    SECTORS.forEach(async (s) => {
      try {
        const r = await fetch(`/api/scan?sector=${s.id}`);
        const d = await r.json();
        if (!alive) return;
        setState((p) => ({ ...p, [s.id]: r.ok ? { status: "done", tokens: d.tokens || [], reads: d.reads || {}, at: d.at } : { status: "error", error: d.error || "request failed", missingKey: d.missingKey } }));
      } catch {
        if (alive) setState((p) => ({ ...p, [s.id]: { status: "error", error: "couldn't reach the server" } }));
      }
    });
    return () => { alive = false; };
  }, []);

  const stats = SECTORS.map((s) => ({ s, st: sectorStats(state[s.id]) }));
  const ready = stats.filter((x) => x.st && x.st.items.length) as { s: Sector; st: NonNullable<ReturnType<typeof sectorStats>> }[];
  const pending = SECTORS.filter((s) => state[s.id].status === "loading").length;
  const marketAvg = ready.length ? ready.reduce((a, x) => a + x.st.avg, 0) / ready.length : 0;
  const up = ready.filter((x) => x.st.dir === "bullish").length;
  const down = ready.filter((x) => x.st.dir === "bearish").length;
  const missingKey = SECTORS.some((s) => { const x = state[s.id]; return x.status === "error" && x.missingKey; });

  let headline = "Reading every sector";
  if (!pending && !ready.length) headline = "No sector could be read";
  else if (ready.length) {
    if (up > down && up > ready.length / 2) headline = `Solana leans Buy today: ${up} of ${ready.length} sectors`;
    else if (down > up && down > ready.length / 2) headline = `Solana leans Sell today: ${down} of ${ready.length} sectors`;
    else headline = "Solana sectors are split today";
  }

  return (
    <>
      <section className="hero">
        <CompassDial score={marketAvg} active={ready.length > 0} />
        <div>
          <h1>{headline}</h1>
          <p>
            Each sector is a CoinGecko category. Its largest coins that trade actively on Solana get the full Compass read, and the sector
            score is their average. The needle shows the average across sectors.
          </p>
          {ready.length > 0 && (
            <div className="tally num">
              <span className="up"><b>{up}</b> lean Buy</span>
              <span className="down"><b>{down}</b> lean Sell</span>
              <span className="muted"><b>{ready.length - up - down}</b> Neutral</span>
              {pending > 0 && <span className="faint">{pending} still reading</span>}
            </div>
          )}
        </div>
      </section>

      {missingKey && <div className="banner" role="alert">The CoinGecko API key is missing. Add COINGECKO_API_KEY to the server environment and redeploy.</div>}

      <div className="sectors">
        {SECTORS.map((s) => <SectorRow key={s.id} sector={s} state={state[s.id]} />)}
      </div>
    </>
  );
}

function SectorRow({ sector, state }: { sector: Sector; state: SectorState }) {
  const st = sectorStats(state);
  const call = st && st.items.length ? CALL[st.dir] : null;
  return (
    <section className="sector" aria-labelledby={`sec-${sector.id}`}>
      <div className="sector-head">
        <div>
          <h2 id={`sec-${sector.id}`} className="sector-name">{sector.label}</h2>
          <div className="faint sector-blurb">{sector.blurb}</div>
        </div>
        {state.status === "loading" && <span className="faint loading">Reading</span>}
        {state.status === "error" && <span className="faint">Couldn&apos;t read: {state.error}</span>}
        {st && call && (
          <div className="sector-read">
            <MiniNeedle score={st.avg} color={call.color} />
            <span className={`call ${call.cls}`}>{call.label} <span className="call-pct num">{st.avg >= 0 ? "+" : ""}{st.avg.toFixed(2)}</span></span>
            <span className="faint num sector-count">{st.counts.bullish} Buy, {st.counts.bearish} Sell, {st.counts.neutral} Neutral</span>
          </div>
        )}
        {st && !call && <span className="faint">None of its tokens has enough history to read</span>}
      </div>
      {state.status === "done" && state.tokens.length === 0 && (
        <p className="faint sector-empty">No coin in this category trades actively enough on Solana right now.</p>
      )}
      {state.status === "done" && state.tokens.length > 0 && (
        <ul className="sector-tokens">
          {state.tokens.map((t) => {
            const r = state.reads[t.address];
            const c = isRead(r) ? CALL[r.overall.dir] : null;
            return (
              <li key={t.address}>
                <Link href={`/token/${t.mint || t.address}`} className="stok">
                  <TokenLogo src={t.image} symbol={t.symbol} size={24} />
                  <span className="stok-sym">{t.symbol}</span>
                  <span className={t.change24h >= 0 ? "up stok-chg num" : "down stok-chg num"}>{fmtPct(t.change24h)}</span>
                  {c ? <span className={`call ${c.cls}`}>{c.label}</span> : <span className="faint stok-na">no read</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
