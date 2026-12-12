"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PriceChart } from "@/components/PriceChart";
import { TokenLogo } from "@/components/TokenLogo";
import { fmtPct } from "@/lib/format";
import { CapValue } from "@/components/CapValue";

interface Badge {
  found: boolean; q: string; symbol: string; name: string; mint: string; pool: string; image: string | null;
  price: number; change24h: number; liquidity: number; marketCap?: number | null; fdv?: number | null; risky: boolean; risks: string[];
  read: { dir: string; strong: boolean; score: number; tf: Record<string, string | null> } | null; summary: string;
}
type Slot = { q: string; tf: string };

const TFS = ["15m", "1h", "4h", "1d"];
const DEFAULT: Slot[] = [{ q: "SOL", tf: "1h" }, { q: "WIF", tf: "1h" }, { q: "BONK", tf: "1h" }, { q: "JUP", tf: "1h" }];
const LAYOUTS = [1, 2, 4] as const;
const LABEL: Record<string, string> = { bullish: "Buy", bearish: "Sell", neutral: "Neutral" };
const COLOR: Record<string, string> = { bullish: "var(--buy)", bearish: "var(--sell)", neutral: "var(--neutral)" };
const STORE = "tc-multi";
const REFRESH_MS = 120_000;
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SYM = /^\$?[A-Za-z][A-Za-z0-9]{0,11}$/;

const clean = (q: string) => { const t = q.trim(); return ADDR.test(t) ? t : SYM.test(t) ? t.replace(/^\$/, "").toUpperCase() : ""; };

function Panel({ slot, index, tick, onChange, height }: { slot: Slot; index: number; tick: number; onChange: (s: Slot) => void; height: number }) {
  const [b, setB] = useState<Badge | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(slot.q);

  useEffect(() => {
    let alive = true;
    if (!b || b.q.replace(/^\$/, "") !== slot.q) { setState("loading"); setB(null); }
    const q = ADDR.test(slot.q) ? slot.q : `$${slot.q}`;
    fetch(`/api/badge?q=${encodeURIComponent(q)}`).then(async (r) => {
      const d = await r.json();
      if (!alive) return;
      if (!r.ok) { setState("error"); return; }
      if (!d.found) { setState("missing"); setB(null); return; }
      setB(d); setState("ready");
    }).catch(() => alive && setState("error"));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slot.q, tick]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = clean(text);
    if (!q) return;
    setEditing(false);
    onChange({ ...slot, q });
  };

  return (
    <section className="mc-panel" aria-label={`Chart ${index + 1}`}>
      <header className="mc-head">
        {editing || state === "missing" ? (
          <form className="mc-form" onSubmit={submit}>
            <input autoFocus={editing} value={text} onChange={(e) => setText(e.target.value)} placeholder="Symbol or mint" aria-label={`Token for chart ${index + 1}`} />
            <button className="btn btn-ink" type="submit">Show</button>
            {editing && <button className="btn" type="button" onClick={() => { setEditing(false); setText(slot.q); }}>Cancel</button>}
          </form>
        ) : (
          <>
            <TokenLogo src={b?.image ?? null} symbol={b?.symbol || slot.q} size={26} />
            <div className="mc-id">
              {b ? <Link href={`/token/${b.mint}`} className="tok tok-link">{b.symbol}</Link> : <b>{slot.q}</b>}
              {b && <span className="num mc-px">MC <CapValue t={{ priceUsd: b.price, marketCap: b.marketCap, fdv: b.fdv }} /> <span className={b.change24h >= 0 ? "up" : "down"}>{fmtPct(b.change24h)}</span></span>}
            </div>
            <button className="btn mc-swap" onClick={() => { setText(""); setEditing(true); }} aria-label={`Change token in chart ${index + 1}`}>Change</button>
          </>
        )}
      </header>

      {state === "missing" && <div className="mc-empty">No Solana token found for {slot.q}. Type a symbol like WIF or paste a mint address.</div>}
      {state === "error" && <div className="mc-empty">Couldn&apos;t load {slot.q} right now. It retries on the next refresh.</div>}
      {state === "loading" && !b && <div className="mc-empty loading">Reading {slot.q}</div>}

      {b && state !== "missing" && (
        <>
          <div className="mc-read">
            {b.read ? (
              <span className="mc-call" style={{ background: COLOR[b.read.dir] }}>
                {b.read.strong ? `Strong ${LABEL[b.read.dir].toLowerCase()}` : LABEL[b.read.dir]} {b.read.score >= 0 ? "+" : ""}{b.read.score.toFixed(2)}
              </span>
            ) : <span className="faint">Too new to read</span>}
            <div className="mc-tfs" role="group" aria-label="Chart timeframe">
              {TFS.map((t) => {
                const d = b.read?.tf[t];
                return (
                  <button key={t} className={`mc-tf ${slot.tf === t ? "on" : ""}`} aria-pressed={slot.tf === t} onClick={() => onChange({ ...slot, tf: t })}
                    title={`${t} read: ${d ? LABEL[d] : "not enough history"}. Click to show the ${t} chart.`}>
                    <i style={{ background: d ? COLOR[d] : "var(--rule)" }} aria-hidden="true" />{t}
                  </button>
                );
              })}
            </div>
            {b.risky && <span className="risk-tag" title={b.risks.join(". ")}>high risk</span>}
          </div>
          <PriceChart key={`${b.pool}-${slot.tf}-${tick}`} pool={b.pool} mint={b.mint} tf={slot.tf} symbol={b.symbol} height={height} compact />
          {b.summary && <p className="mc-sum">{b.summary}</p>}
        </>
      )}
    </section>
  );
}

function MultiInner() {
  const sp = useSearchParams();
  const [slots, setSlots] = useState<Slot[]>(DEFAULT);
  const [layout, setLayout] = useState<number>(4);
  const [tick, setTick] = useState(0);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  const last = useRef(Date.now());

  // URL first, then the last setup in this browser, then the defaults
  useEffect(() => {
    document.title = "Multi chart | Talons Compass";
    const fromUrl = (sp.get("t") || "").split(",").map(clean).filter(Boolean).slice(0, 4);
    const tf = TFS.includes(sp.get("tf") || "") ? sp.get("tf")! : null;
    let saved: { slots?: Slot[]; layout?: number } = {};
    try { saved = JSON.parse(localStorage.getItem(STORE) || "{}"); } catch { saved = {}; }
    if (fromUrl.length) {
      const next = DEFAULT.map((d, i) => ({ q: fromUrl[i] || d.q, tf: tf || d.tf }));
      setSlots(next);
      setLayout(fromUrl.length >= 3 ? 4 : fromUrl.length);
    } else if (Array.isArray(saved.slots) && saved.slots.length === 4) {
      setSlots(saved.slots.map((s, i) => ({ q: clean(String(s.q || "")) || DEFAULT[i].q, tf: TFS.includes(s.tf) ? s.tf : "1h" })));
      if (LAYOUTS.includes(saved.layout as 1 | 2 | 4)) setLayout(saved.layout!);
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(STORE, JSON.stringify({ slots, layout })); } catch { /* private mode */ }
    const shown = slots.slice(0, layout);
    const url = `/multi?t=${shown.map((s) => s.q).join(",")}${shown.every((s) => s.tf === shown[0].tf) ? `&tf=${shown[0].tf}` : ""}`;
    window.history.replaceState(null, "", url);
  }, [slots, layout, ready]);

  // Fresh candles and reads every 2 minutes while the tab is visible
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - last.current >= REFRESH_MS) { last.current = Date.now(); setTick((t) => t + 1); }
    }, 10_000);
    return () => clearInterval(id);
  }, []);

  const setSlot = useCallback((i: number, s: Slot) => setSlots((all) => all.map((x, k) => (k === i ? s : x))), []);
  const allTf = (tf: string) => setSlots((all) => all.map((s) => ({ ...s, tf })));
  const sameTf = slots.slice(0, layout).every((s) => s.tf === slots[0].tf) ? slots[0].tf : "";
  const share = () => {
    navigator.clipboard?.writeText(window.location.href).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }).catch(() => {});
  };
  const height = layout === 1 ? 520 : layout === 2 ? 440 : 300;

  return (
    <>
      <section className="mc-top">
        <div>
          <h1>Multi chart</h1>
          <p className="faint">Up to four Solana tokens side by side, each with its Compass read. Click a timeframe on a chart to switch it, or set them all at once.</p>
        </div>
        <div className="mc-controls">
          <div className="mc-seg" role="group" aria-label="Charts on screen">
            {LAYOUTS.map((n) => <button key={n} className={layout === n ? "on" : ""} aria-pressed={layout === n} onClick={() => setLayout(n)}>{n === 1 ? "1 chart" : `${n} charts`}</button>)}
          </div>
          <div className="mc-seg" role="group" aria-label="Timeframe for every chart">
            {TFS.map((t) => <button key={t} className={sameTf === t ? "on" : ""} aria-pressed={sameTf === t} onClick={() => allTf(t)}>{t}</button>)}
          </div>
          <button className="btn" onClick={() => { last.current = Date.now(); setTick((t) => t + 1); }}>Refresh</button>
          <button className="btn" onClick={share}>{copied ? "Link copied" : "Copy link"}</button>
        </div>
      </section>

      {ready && (
        <div className={`mc-grid mc-${layout}`}>
          {slots.slice(0, layout).map((s, i) => <Panel key={i} index={i} slot={s} tick={tick} height={height} onChange={(x) => setSlot(i, x)} />)}
        </div>
      )}
      <p className="faint mc-foot">Charts and reads refresh every 2 minutes while this tab is open. Your layout is saved in this browser. Data by CoinGecko API. Not financial advice.</p>
    </>
  );
}

export default function MultiPage() {
  return <Suspense fallback={<div className="status loading">Loading charts</div>}><MultiInner /></Suspense>;
}
