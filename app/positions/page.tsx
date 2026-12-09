"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { TokenLogo } from "@/components/TokenLogo";
import { fmtPrice } from "@/lib/format";
import { Position, Snap, compare, loadPositions, savePositions, STORE, flipLevel, flipCheck } from "@/lib/positions";

const EVERY_MS = 60_000;
const FLIP_EVERY_MS = 5 * 60_000;
const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 2 })}`;
const pct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
const ago = (iso: string) => { const s = (Date.now() - Date.parse(iso)) / 1000; return s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)}h ago`; };

// Where the price sits between the stop and the second target, as a share of the bar
function spot(p: Position, price: number) {
  const lo = p.stop, hi = p.tp2;
  const at = (v: number) => Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100));
  return { now: at(price), entry: at(p.entry), tp1: at(p.tp1) };
}

export default function PositionsPage() {
  const [list, setList] = useState<Position[]>([]);
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");
  const [, tick] = useState(0);
  const busy = useRef(false);
  const flipCache = useRef(new Map<string, { at: number; level: { price: number; to: string } | null }>());

  useEffect(() => {
    document.title = "Your positions | Talons Compass";
    setList(loadPositions());
    setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
    setReady(true);
    // Another tab changed the list
    const onStorage = (e: StorageEvent) => { if (e.key === STORE) setList(loadPositions()); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const notify = (title: string, body: string, mint: string) => {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    try {
      const n = new Notification(title, { body, tag: `${mint}-${body.slice(0, 40)}`, icon: "/favicon.ico" });
      n.onclick = () => { window.focus(); window.location.href = `/token/${mint}`; };
    } catch { /* some mobile browsers only allow notifications from a service worker */ }
  };

  const check = useCallback(async () => {
    if (busy.current) return;
    busy.current = true; setChecking(true);
    let current = loadPositions();
    let fresh = 0;
    for (const p of current) {
      try {
        const r = await fetch(`/api/watch?mint=${p.mint}`);
        if (!r.ok) continue;
        const s: Snap = await r.json();
        if (!s.found) continue;
        let { next, fresh: alerts } = compare(p, s);
        // Flip prices take a few seconds to work out and are cached for 5 minutes, so they refresh on their own clock
        if (s.pool && next.base) {
          const fc = flipCache.current.get(p.mint);
          let level = fc?.level ?? null;
          if (!fc || Date.now() - fc.at > FLIP_EVERY_MS) {
            try {
              const fr = await fetch(`/api/flip?pool=${s.pool}&mint=${p.mint}`);
              if (fr.ok) { level = flipLevel((await fr.json()).overall); flipCache.current.set(p.mint, { at: Date.now(), level }); }
            } catch { /* keep the last level */ }
          }
          const f = flipCheck(next, s.price, level);
          next = f.next;
          alerts = [...alerts, ...f.fresh];
        }
        current = loadPositions().map((x) => (x.id === p.id ? next : x)); // keep removals made meanwhile
        savePositions(current);
        for (const a of alerts) { fresh++; notify(a.kind === "target" ? "Target reached" : a.kind === "stop" ? "Stop reached" : a.kind === "danger" ? "Warning" : "Update", a.text, p.mint); }
      } catch { /* try again next round */ }
    }
    setList(loadPositions());
    setCheckedAt(new Date().toISOString());
    document.title = fresh ? `(${fresh}) Your positions | Talons Compass` : "Your positions | Talons Compass";
    busy.current = false; setChecking(false);
  }, []);

  useEffect(() => {
    if (!ready || !list.length) return;
    check();
    const id = setInterval(check, EVERY_MS);
    const t = setInterval(() => tick((x) => x + 1), 15_000);
    return () => { clearInterval(id); clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, list.length]);

  const remove = (id: string) => { const next = loadPositions().filter((p) => p.id !== id); savePositions(next); setList(next); };
  const askPerm = async () => { if (typeof Notification === "undefined") return; setPerm(await Notification.requestPermission()); };

  return (
    <>
      <section className="tr-head">
        <h1>{list.length ? `Watching ${list.length} ${list.length === 1 ? "position" : "positions"}` : "Your positions"}</h1>
        <p>
          Compass checks every position once a minute: your targets and stop, liquidity leaving the pool, mint or freeze authority turning back on,
          holders piling up, the most profitable wallets selling, and the read turning. Positions stay in this browser only.
        </p>
        {list.length > 0 && (
          <div className="ps-bar">
            {perm === "granted" ? <span className="ps-on">Alerts on</span>
              : perm === "denied" ? <span className="faint">Notifications are blocked for this site. Allow them in your browser settings to get alerts.</span>
              : perm === "unsupported" ? <span className="faint">This browser can&apos;t show notifications. Alerts still appear on this page.</span>
              : <button className="btn btn-ink" onClick={askPerm}>Turn on alerts</button>}
            <span className="faint">{checking ? "Checking now" : checkedAt ? `Checked ${ago(checkedAt)}` : ""}</span>
            <span className="faint">Alerts only arrive while a Compass tab is open.</span>
          </div>
        )}
      </section>

      {ready && !list.length && (
        <div className="sheet empty">
          No positions yet. Make a plan in the <Link href="/plan">Position planner</Link> and press &ldquo;Watch this position&rdquo;.
        </div>
      )}

      <ul className="ps-list">
        {list.map((p) => {
          const s = p.last;
          const value = s ? p.units * s.price : null;
          const pl = value !== null ? value - p.size : null;
          const b = s ? spot(p, s.price) : null;
          return (
            <li key={p.id} className="ps-card">
              <header className="ps-head">
                <TokenLogo src={p.image} symbol={p.symbol} size={34} />
                <div className="ps-id">
                  <Link href={`/token/${p.mint}`} className="tok tok-link">{p.symbol}</Link>
                  <span className="tok-sub num">{money(p.size)} at {fmtPrice(p.entry)} · added {ago(p.addedAt)}</span>
                </div>
                <div className="ps-pl num">
                  {s ? <><b>{fmtPrice(s.price)}</b><span className={pl! >= 0 ? "up" : "down"}>{money(pl!)} ({pct((s.price / p.entry - 1) * 100)})</span></> : <span className="faint loading">First check</span>}
                </div>
              </header>

              {b && (
                <div className="ps-track" aria-label={`Price between stop ${fmtPrice(p.stop)} and second target ${fmtPrice(p.tp2)}`}>
                  <div className="ps-rail" />
                  <span className="ps-tick ps-entry" style={{ left: `${b.entry}%` }} title={`Entry ${fmtPrice(p.entry)}`} />
                  <span className="ps-tick ps-tp1" style={{ left: `${b.tp1}%` }} title={`First target ${fmtPrice(p.tp1)}`} />
                  <span className="ps-now" style={{ left: `${b.now}%` }} />
                  <div className="ps-labels num">
                    <span className="down">Stop {fmtPrice(p.stop)}{p.hit.stop ? " · hit" : ""}</span>
                    <span className="ps-l1" style={{ left: `${Math.min(80, Math.max(20, b.tp1))}%` }}>Target 1 {fmtPrice(p.tp1)}{p.hit.tp1 ? " · hit" : ""}</span>
                    <span className="up">Target 2 {fmtPrice(p.tp2)}{p.hit.tp2 ? " · hit" : ""}</span>
                  </div>
                </div>
              )}

              {p.flip && s && (
                <p className="ps-flip">
                  Flip price: the overall read turns <b className={p.flip.to === "bearish" ? "down" : ""}>{p.flip.to === "bearish" ? "Sell" : p.flip.to === "bullish" ? "Buy" : "Neutral"}</b> below{" "}
                  <span className="num">{fmtPrice(p.flip.price)}</span>
                  <span className="faint"> ({pct((p.flip.price / s.price - 1) * 100)} from now). You get an alert 2% before it.</span>
                </p>
              )}

              {p.alerts.length > 0 ? (
                <ul className="ps-alerts">
                  {p.alerts.slice(0, 4).map((a, i) => <li key={i} className={`ps-a ps-${a.kind}`}><span className="faint">{ago(a.at)}</span> {a.text}</li>)}
                </ul>
              ) : s ? <p className="faint ps-quiet">Nothing has changed since you started watching.</p> : null}

              <div className="ps-actions">
                <a className="btn" href={`https://jup.ag/swap/${p.mint}-SOL`} target="_blank" rel="noopener noreferrer">Sell on Jupiter</a>
                <Link className="btn" href={`/check?q=${p.mint}&usd=${Math.round(p.size)}`}>Check again</Link>
                <button className="btn ps-remove" onClick={() => remove(p.id)} aria-label={`Stop watching ${p.symbol}`}>Stop watching</button>
              </div>
            </li>
          );
        })}
      </ul>
      {list.length > 0 && <p className="faint fr-foot">Checks use CoinGecko data cached for up to a minute. A sudden move can happen between checks. Data by CoinGecko API. Not financial advice.</p>}
    </>
  );
}
