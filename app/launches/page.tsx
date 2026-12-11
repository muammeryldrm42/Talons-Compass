"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { TokenLogo } from "@/components/TokenLogo";

interface Ev { type: "launchpad_new" | "launchpad_graduated" | "dex_new"; mint: string; name: string | null; symbol: string | null; pool: string | null; fromPool: string | null; dex: string | null; t: number }
interface Check {
  pool: string | null; dex: string | null; indexed: boolean; price: number | null; liquidity: number; volume24h: number; buyers: number; sellers: number; change: number | null;
  mintAuthority: boolean | null; freezeAuthority: boolean | null; honeypot: boolean | null; removedUsd: number; removals: number; lastRemoveAt: string | null; pulled: boolean;
  verdict: "clean" | "danger" | "pending"; fails: string[];
}
interface Card { mint: string; name: string | null; symbol: string | null; pool: string | null; born: number; graduatedAt: number | null; kind: "launchpad" | "dex"; check: Check | null; checks: number; nextCheck: number }

const MAX_CARDS = 80;
const FIRST_CHECK_MS = 40_000;
const RECHECK_MS = 90_000;
const WATCH_FOR_MS = 15 * 60_000;
const PARALLEL = 3;
const FILTERS = [
  { key: "all", label: "Everything" },
  { key: "graduated", label: "Graduated" },
  { key: "clean", label: "Passed checks" },
  { key: "danger", label: "Rug signs" },
] as const;
const DEX: Record<string, string> = { "pump-fun": "Pump.fun", pumpswap: "PumpSwap", "raydium-launchlab": "LetsBonk", "meteora-dbc": "Meteora DBC", "boop-fun": "Boop.fun", "letsbonk-fun": "LetsBonk", stonkfun: "StonkFun", "bags-fm": "Bags.fm", moonshot: "Moonshot", moonit: "Moonit", heaven: "Heaven", raydium: "Raydium", "raydium-clmm": "Raydium", meteora: "Meteora", "meteora-dlmm": "Meteora", orca: "Orca" };

const usd = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${Math.round(n)}`);
function age(sec: number) { const s = Math.max(0, Math.floor(Date.now() / 1000 - sec)); return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)}h ago`; }

export default function LaunchesPage() {
  const [cards, setCards] = useState<Card[]>([]);
  const [mode, setMode] = useState<"connecting" | "live" | "polling">("connecting");
  const [pollEvery, setPollEvery] = useState(10);
  const [filter, setFilter] = useState<string>("all");
  const [paused, setPaused] = useState(false);
  const [stats, setStats] = useState({ launches: 0, graduated: 0, since: Date.now() });
  const [, tick] = useState(0);
  const pausedRef = useRef(false);
  const buffer = useRef<Ev[]>([]);
  const cardsRef = useRef<Card[]>([]);
  const seenMints = useRef<Set<string>>(new Set());
  const seenGrads = useRef<Set<string>>(new Set());
  useEffect(() => { cardsRef.current = cards; }, [cards]);

  const apply = (e: Ev) => {
    setCards((list) => {
      const i = list.findIndex((c) => c.mint === e.mint);
      if (i >= 0) {
        const c = list[i];
        const next = { ...c, name: c.name || e.name, symbol: c.symbol || e.symbol, pool: e.type === "launchpad_graduated" && e.pool ? e.pool : c.pool,
          graduatedAt: e.type === "launchpad_graduated" ? e.t : c.graduatedAt, nextCheck: e.type === "launchpad_graduated" ? Date.now() + FIRST_CHECK_MS : c.nextCheck };
        return [next, ...list.slice(0, i), ...list.slice(i + 1)];
      }
      const card: Card = { mint: e.mint, name: e.name, symbol: e.symbol, pool: e.pool || e.fromPool, born: e.t, graduatedAt: e.type === "launchpad_graduated" ? e.t : null,
        kind: e.type === "dex_new" ? "dex" : "launchpad", check: null, checks: 0, nextCheck: Date.now() + FIRST_CHECK_MS };
      return [card, ...list].slice(0, MAX_CARDS);
    });
    // Count each token once, even when the stream repeats an event after reconnecting
    if (e.type === "launchpad_graduated") {
      if (!seenGrads.current.has(e.mint)) { seenGrads.current.add(e.mint); setStats((s) => ({ ...s, graduated: s.graduated + 1 })); }
    } else if (!seenMints.current.has(e.mint)) { seenMints.current.add(e.mint); setStats((s) => ({ ...s, launches: s.launches + 1 })); }
  };

  // The live feed
  useEffect(() => {
    document.title = "Live launches | Talons Compass";
    const es = new EventSource("/api/launches/stream");
    es.addEventListener("launch", (m) => {
      try {
        const e: Ev = JSON.parse((m as MessageEvent).data);
        if (pausedRef.current) buffer.current.push(e); else apply(e);
      } catch { /* skip a bad line */ }
    });
    es.addEventListener("mode", (m) => { try { const d = JSON.parse((m as MessageEvent).data); setMode(d.mode); if (d.every) setPollEvery(d.every); } catch { /* ignore */ } });
    const t = setInterval(() => tick((x) => x + 1), 5000);
    return () => { es.close(); clearInterval(t); };
  }, []);

  // Checks young tokens on a schedule: first at 40 seconds, then every 90 seconds for 15 minutes
  useEffect(() => {
    let running = 0, alive = true;
    const run = async () => {
      if (!alive) return;
      const now = Date.now();
      const due = cardsRef.current.filter((c) => c.nextCheck <= now && now - c.born * 1000 < WATCH_FOR_MS + 60_000).slice(0, PARALLEL - running);
      for (const c of due) {
        running++;
        setCards((l) => l.map((x) => (x.mint === c.mint ? { ...x, nextCheck: Date.now() + RECHECK_MS } : x)));
        fetch(`/api/launches/check?mint=${c.mint}${c.pool ? `&pool=${c.pool}` : ""}`).then((r) => (r.ok ? r.json() : null)).then((d: Check | null) => {
          if (d) setCards((l) => l.map((x) => (x.mint === c.mint ? { ...x, check: d, checks: x.checks + 1, pool: x.pool || d.pool } : x)));
        }).catch(() => {}).finally(() => { running--; });
      }
    };
    const id = setInterval(run, 3000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  const togglePause = () => {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
    if (!pausedRef.current) { const b = buffer.current; buffer.current = []; b.forEach(apply); }
  };

  const shown = useMemo(() => cards.filter((c) =>
    filter === "all" ? true : filter === "graduated" ? !!c.graduatedAt : filter === "clean" ? c.check?.verdict === "clean" : c.check?.verdict === "danger"), [cards, filter]);
  const counts = useMemo(() => ({ clean: cards.filter((c) => c.check?.verdict === "clean").length, danger: cards.filter((c) => c.check?.verdict === "danger").length, graduated: cards.filter((c) => c.graduatedAt).length }), [cards]);
  const minutes = Math.max(1, Math.round((Date.now() - stats.since) / 60000));

  return (
    <>
      <section className="tr-head">
        <h1>Solana tokens, as they launch</h1>
        <p>
          Every new Solana token appears here the moment CoinGecko indexes it: launchpad launches, graduations to a DEX, and tokens launched straight on a
          DEX. Each one is checked for the first 15 minutes: mint and freeze authority, honeypot flag, liquidity, buyers and sellers, and liquidity pulled
          out of the pool.
        </p>
        <div className="lv-bar" role="status" aria-live="polite">
          <span className={`lv-dot lv-${mode}`} aria-hidden="true" />
          <span>{mode === "live" ? "Live from CoinGecko's launch stream" : mode === "polling" ? `Checking the newest pools every ${pollEvery} seconds` : "Connecting"}</span>
          <span className="faint num">{stats.launches} launches and {stats.graduated} graduations in the {minutes} {minutes === 1 ? "minute" : "minutes"} this page has been open</span>
          <button className="btn" onClick={togglePause} aria-pressed={paused}>{paused ? `Resume (${buffer.current.length} waiting)` : "Pause"}</button>
        </div>
      </section>

      <div className="fr-bar">
        <div className="fr-tabs" role="tablist" aria-label="Show">
          {FILTERS.map((f) => (
            <button key={f.key} role="tab" aria-selected={filter === f.key} className={`fr-tab ${f.key === "clean" ? "fr-safe" : f.key === "danger" ? "fr-danger" : ""} ${filter === f.key ? "on" : ""}`} onClick={() => setFilter(f.key)}>
              {f.label}{f.key !== "all" && <b>{counts[f.key as "clean" | "danger" | "graduated"]}</b>}
            </button>
          ))}
        </div>
      </div>

      {!shown.length ? (
        <div className="sheet empty">
          {!cards.length ? "Waiting for the next launch. On a normal day a new Solana token appears every few seconds." : filter === "clean" ? "No token has passed every check yet. Checks start 40 seconds after a launch." : filter === "danger" ? "No rug signs so far." : "No graduation yet since this page opened."}
        </div>
      ) : (
        <ul className="la-list">
          {shown.map((c) => {
            const k = c.check;
            return (
              <li key={c.mint} className={`la-card la-${k?.verdict || "new"}`}>
                <div className="la-top">
                  <TokenLogo src={`/api/launches/logo?mint=${c.mint}`} symbol={c.symbol || "?"} size={36} />
                  <div className="la-id">
                    <b className="la-sym">{c.symbol || "Unnamed"}</b>
                    <span className="faint la-name">{c.name && c.name !== c.symbol ? c.name : c.mint.slice(0, 6) + "..." + c.mint.slice(-4)}</span>
                  </div>
                  <span className="la-age faint num">{age(c.graduatedAt || c.born)}</span>
                </div>
                <div className="la-tags">
                  <span className="la-tag">{c.graduatedAt ? "Graduated" : c.kind === "dex" ? "New on a DEX" : "Launchpad launch"}</span>
                  {k?.dex && DEX[k.dex] && <span className="la-tag">{DEX[k.dex]}</span>}
                </div>

                {k?.pulled && (
                  <p className="la-rug" role="alert">Rug sign: {usd(k.removedUsd)} of liquidity pulled{k.lastRemoveAt ? ` ${age(Date.parse(k.lastRemoveAt) / 1000)}` : ""}.</p>
                )}

                {!k ? (
                  <p className="faint loading la-wait">{Date.now() < c.nextCheck ? "First check in a few seconds" : "Checking"}</p>
                ) : !k.indexed ? (
                  <p className="faint la-wait">No trading pool indexed yet. Checking again.</p>
                ) : (
                  <>
                    <ul className="fr-checks" aria-label="Checks">
                      <li className={`fr-check fr-${k.mintAuthority === false ? "pass" : k.mintAuthority ? "fail" : "unknown"}`} title="Mint authority">{k.mintAuthority === false ? "✓" : k.mintAuthority ? "✕" : "?"} Mint</li>
                      <li className={`fr-check fr-${k.freezeAuthority === false ? "pass" : k.freezeAuthority ? "fail" : "unknown"}`} title="Freeze authority">{k.freezeAuthority === false ? "✓" : k.freezeAuthority ? "✕" : "?"} Freeze</li>
                      <li className={`fr-check fr-${k.honeypot === false ? "pass" : k.honeypot ? "fail" : "unknown"}`} title="Honeypot flag">{k.honeypot === false ? "✓" : k.honeypot ? "✕" : "?"} Sellable</li>
                      <li className={`fr-check fr-${k.pulled ? "fail" : "pass"}`} title="Liquidity pulled from the pool">{k.pulled ? "✕" : "✓"} Liquidity kept</li>
                    </ul>
                    <div className="la-stats num">
                      <span>Liquidity <b>{usd(k.liquidity)}</b></span>
                      <span>Volume <b>{usd(k.volume24h)}</b></span>
                      <span>Buyers / sellers <b>{k.buyers} / {k.sellers}</b></span>
                    </div>
                  </>
                )}

                <div className="la-actions">
                  <Link className="btn btn-ink" href={`/token/${c.mint}${(k?.pool || c.pool) ? `?pool=${k?.pool || c.pool}` : ""}`}>Compass read</Link>
                  <Link className="btn" href={`/check?q=${c.mint}`}>Check before buying</Link>
                  <a className="btn" href={`https://jup.ag/swap/SOL-${c.mint}`} target="_blank" rel="noopener noreferrer">Jupiter</a>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="faint fr-foot">
        New tokens are the riskiest thing on Solana; most go to zero within hours. Checks run 40 seconds after a launch and every 90 seconds for 15 minutes.
        Liquidity counts as pulled when removals add up to half or more of what the pool held. Sniper and bundle wallets are not reported by CoinGecko.
        Data by CoinGecko API. Not financial advice.
      </p>
    </>
  );
}
