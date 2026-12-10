"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

interface Dex {
  id: string; name: string; variants: string[]; vol24: number; vol6: number; vol1: number;
  share24: number; share6: number; share1: number; momentum: number; pools: number;
  top: { symbol: string; mint: string; address: string; vol24: number } | null;
}
interface Resp { dexes: Dex[]; total: { vol24: number; vol6: number; vol1: number }; scanned: number; poolsCounted: number; excluded: { pools: number; vol24: number }; at: string }

const WINDOWS = [
  { key: "24", label: "24 hours", share: "share24", vol: "vol24" },
  { key: "6", label: "Last 6 hours", share: "share6", vol: "vol6" },
  { key: "1", label: "Last hour", share: "share1", vol: "vol1" },
] as const;
const SHOWN = 8;

const usd = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(0)}K` : `$${n.toFixed(0)}`);
const pct = (n: number) => `${n.toFixed(n >= 10 ? 0 : 1)}%`;
const pts = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)} pts`;

export default function DexesPage() {
  const [d, setD] = useState<Resp | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [win, setWin] = useState<"24" | "6" | "1">("24");

  useEffect(() => {
    document.title = "Solana DEX share | Talons Compass";
    fetch("/api/dexes").then(async (r) => {
      const x = await r.json();
      if (!r.ok) { setError(x.error || "request failed"); setState("error"); return; }
      setD(x); setState("ready");
    }).catch(() => { setError("Couldn't reach the server. Check your connection and reload."); setState("error"); });
  }, []);

  const w = WINDOWS.find((x) => x.key === win)!;
  const bars = useMemo(() => {
    if (!d) return [];
    const sorted = [...d.dexes].sort((a, b) => (b[w.share] as number) - (a[w.share] as number));
    const head = sorted.slice(0, SHOWN).map((x) => ({ id: x.id, name: x.name, share: x[w.share] as number, vol: x[w.vol] as number, pools: x.pools }));
    const rest = sorted.slice(SHOWN);
    if (rest.length) head.push({ id: "other", name: `Other (${rest.length})`, share: rest.reduce((a, x) => a + (x[w.share] as number), 0), vol: rest.reduce((a, x) => a + (x[w.vol] as number), 0), pools: rest.reduce((a, x) => a + x.pools, 0) });
    return head;
  }, [d, w]);
  const max = Math.max(1, ...bars.map((b) => b.share));

  const leader = d?.dexes[0];
  const riser = d ? [...d.dexes].filter((x) => x.share24 >= 1).sort((a, b) => b.momentum - a.momentum)[0] : null;
  const faller = d ? [...d.dexes].filter((x) => x.share24 >= 1).sort((a, b) => a.momentum - b.momentum)[0] : null;
  const headline = leader ? `${leader.name} handled ${pct(leader.share24)} of Solana DEX volume in the last 24 hours` : "Which Solana DEX is getting the volume";

  return (
    <>
      <section className="tr-head">
        <h1>{headline}</h1>
        <p>
          {d && riser && riser.momentum >= 1
            ? `${riser.name} is gaining right now: ${pct(riser.share6)} of the last 6 hours against ${pct(riser.share24)} over the full day${faller && faller.momentum <= -1 ? `, while ${faller.name} slipped to ${pct(faller.share6)} from ${pct(faller.share24)}` : ""}. `
            : d ? "No DEX is gaining or losing more than a point of share in the last 6 hours. " : ""}
          Shares come from the {d ? d.scanned : 200} busiest Solana pools on CoinGecko, grouped by DEX, with wash-traded pools left out.
        </p>
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Adding up volume across Solana&apos;s busiest pools</div>}

      {d && (
        <>
          <section className="dx-chart sheet" aria-labelledby="dx-title">
            <div className="dx-chart-head">
              <h2 id="dx-title">Share of volume, {w.label.toLowerCase()} <span className="faint">{usd(d.total[`vol${win}` as "vol24"])} in total</span></h2>
              <div className="mc-seg" role="group" aria-label="Time window">
                {WINDOWS.map((x) => <button key={x.key} className={win === x.key ? "on" : ""} aria-pressed={win === x.key} onClick={() => setWin(x.key)}>{x.label}</button>)}
              </div>
            </div>
            <ul className="dx-bars">
              {bars.map((b) => (
                <li key={b.id} tabIndex={0} title={`${b.name}: ${pct(b.share)} of volume, ${usd(b.vol)} across ${b.pools} pools`}>
                  <span className="dx-name">{b.name}</span>
                  <span className="dx-track"><span className={`dx-fill ${b.id === "other" ? "dx-other" : ""}`} style={{ width: `${(b.share / max) * 100}%` }} /></span>
                  <span className="dx-val num">{pct(b.share)}</span>
                  <span className="dx-tip" role="tooltip">{usd(b.vol)} · {b.pools} pools</span>
                </li>
              ))}
            </ul>
          </section>

          <div className="sheet dx-table">
            <table className="grid">
              <caption className="sr-only">Volume share by Solana DEX</caption>
              <thead>
                <tr>
                  <th>DEX</th><th className="hide-sm">24h volume</th><th>Share, 24h</th><th>Share, 6h</th><th className="hide-sm">Share, 1h</th>
                  <th>Change</th><th className="hide-sm">Pools</th><th className="hide-sm">Busiest pool</th>
                </tr>
              </thead>
              <tbody>
                {d.dexes.map((x) => (
                  <tr key={x.id}>
                    <td><b>{x.name}</b>{x.variants.length > 1 && <div className="tok-sub">{x.variants.join(", ")}</div>}</td>
                    <td className="num hide-sm">{usd(x.vol24)}</td>
                    <td className="num">{pct(x.share24)}</td>
                    <td className="num">{pct(x.share6)}</td>
                    <td className="num hide-sm">{pct(x.share1)}</td>
                    <td className={`num ${x.momentum >= 0.5 ? "up" : x.momentum <= -0.5 ? "down" : "muted"}`}>{pts(x.momentum)}</td>
                    <td className="num hide-sm">{x.pools}</td>
                    <td className="hide-sm">{x.top ? <Link href={`/token/${x.top.mint}`} className="tok-link">{x.top.symbol}</Link> : "-"}{x.top && <span className="faint"> {usd(x.top.vol24)}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="faint fr-foot">
            Change compares a DEX&apos;s share of the last 6 hours with its share of the full 24 hours; CoinGecko keeps no daily history per DEX, so this is
            the closest honest view of who is gaining now. Counted {d.poolsCounted} pools; left out {d.excluded.pools} {d.excluded.pools === 1 ? "pool" : "pools"} ({usd(d.excluded.vol24)}) whose
            volume looked fake: over 50 times the liquidity, or big volume from a handful of wallets (over $1M a wallet, or $50K or more from five wallets or fewer). Pools beyond the 200 busiest are not counted, so small DEXes read low. Updated{" "}
            {new Date(d.at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}. Data by CoinGecko API.
          </p>
        </>
      )}
    </>
  );
}
