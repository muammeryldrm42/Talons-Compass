"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { TokenLogo } from "@/components/TokenLogo";
import { fmtPrice } from "@/lib/format";
import { addPosition } from "@/lib/positions";

interface Leg { price: number; pct: number; why: string }
interface Plan {
  found: boolean; q: string; reason?: string; symbol: string; name: string; mint: string; image: string | null;
  price: number; entry: number; entryIsPrice: boolean; bank: number; riskPct: number; liquidity: number;
  plan: { tp1: Leg & { share: number; gain: number }; tp2: Leg & { share: number; gain: number }; stop: Leg & { loss: number }; size: number; units: number; rr: number | null; riskUsd: number; capped: boolean };
  slippage: { entry: number | null; exit: number | null };
  read: { dir: string; strong: boolean; tf4: string | null } | null;
  warnings: string[];
  links: { jupiter: string; compass: string; check: string };
}

const RISKS = [1, 2, 5];
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const money = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 0 : 2 })}`;
const big = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(0)}K` : `$${n.toFixed(0)}`);
const slipTxt = (n: number) => (n < 0.01 ? "under 0.01%" : `about ${n.toFixed(n < 1 ? 2 : 1)}%`);
const pct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
const units = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : n.toFixed(n >= 10 ? 0 : 2);

function PlanInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState(sp.get("q") || "");
  const [bank, setBank] = useState(Number(sp.get("bank")) || 1000);
  const [risk, setRisk] = useState(Number(sp.get("risk")) || 2);
  const [entry, setEntry] = useState(sp.get("entry") || "");
  const [d, setD] = useState<Plan | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [watchMsg, setWatchMsg] = useState("");

  const run = async (query: string, b: number, r: number, e: string) => {
    const t = query.trim();
    if (!t) return;
    setState("loading"); setError(""); setD(null);
    const ent = e.trim() ? `&entry=${encodeURIComponent(e.trim())}` : "";
    router.replace(`/plan?q=${encodeURIComponent(t)}&bank=${b}&risk=${r}${ent}`, { scroll: false });
    try {
      const res = await fetch(`/api/plan?q=${encodeURIComponent(ADDR.test(t) ? t : `$${t.replace(/^\$/, "").toUpperCase()}`)}&bank=${b}&risk=${r}${ent}`);
      const x = await res.json();
      if (!res.ok) { setError(x.error || "request failed"); setState("error"); return; }
      setD(x); setState("ready");
      document.title = x.found ? `${x.symbol} trade plan | Talons Compass` : "Position planner | Talons Compass";
    } catch { setError("Couldn't reach the server. Check your connection and try again."); setState("error"); }
  };

  useEffect(() => {
    document.title = "Position planner | Talons Compass";
    if (sp.get("q")) run(sp.get("q")!, Number(sp.get("bank")) || 1000, Number(sp.get("risk")) || 2, sp.get("entry") || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copy = () => {
    if (!d || !d.found) return;
    const p = d.plan;
    const text = [
      `${d.symbol} plan, entry ${fmtPrice(d.entry)}, size ${money(p.size)} (${units(p.units)} ${d.symbol})`,
      `Take profit 1: ${fmtPrice(p.tp1.price)} (${pct(p.tp1.pct)}), sell half`,
      `Take profit 2: ${fmtPrice(p.tp2.price)} (${pct(p.tp2.pct)}), sell the rest`,
      `Stop: ${fmtPrice(p.stop.price)} (${pct(p.stop.pct)}), loss ${money(p.stop.loss)}`,
      p.rr !== null ? `Risk to reward 1 : ${p.rr.toFixed(1)}` : "",
      `${location.origin}/plan?q=${d.mint}&bank=${d.bank}&risk=${d.riskPct}${d.entryIsPrice ? "" : `&entry=${d.entry}`}`,
    ].filter(Boolean).join("\n");
    navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }).catch(() => {});
  };

  const watch = () => {
    if (!d || !d.found) return;
    const r = addPosition({ mint: d.mint, symbol: d.symbol, image: d.image, entry: d.entry, size: d.plan.size, units: d.plan.units, tp1: d.plan.tp1.price, tp2: d.plan.tp2.price, stop: d.plan.stop.price });
    if (r.ok) router.push("/positions"); else setWatchMsg(r.reason || "Couldn't save the position.");
  };

  const p = d?.found ? d.plan : null;
  return (
    <>
      <section className="tr-head">
        <h1>Plan the trade before you take it</h1>
        <p>Pick a token, your bankroll and how much of it you accept to lose. Compass sets take-profit and stop levels from the chart&apos;s own support and resistance, sizes the position to your risk, and checks the pool can take your exit.</p>
        <form className="pl-form" onSubmit={(e) => { e.preventDefault(); run(q, bank, risk, entry); }}>
          <label className="pl-field pl-token"><span>Token</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Contract address or symbol, like WIF" spellCheck={false} autoFocus={!sp.get("q")} /></label>
          <label className="pl-field"><span>Bankroll</span><span className="pl-money">$<input type="number" min={10} value={bank} onChange={(e) => setBank(Math.max(10, Math.round(Number(e.target.value) || 0)))} /></span></label>
          <div className="pl-field"><span id="pl-risk">Risk per trade</span>
            <div className="ck-size" role="group" aria-labelledby="pl-risk">
              {RISKS.map((r) => <button type="button" key={r} className={risk === r ? "on" : ""} aria-pressed={risk === r} onClick={() => setRisk(r)}>{r}%</button>)}
              <label className="ck-custom"><span className="sr-only">Other risk percent</span><input type="number" min={0.1} max={50} step={0.1} value={risk} onChange={(e) => setRisk(Math.min(50, Math.max(0.1, Number(e.target.value) || 0.1)))} />%</label>
            </div>
          </div>
          <label className="pl-field"><span>Entry price <i className="faint">optional</i></span><input value={entry} onChange={(e) => setEntry(e.target.value)} placeholder="Current price" inputMode="decimal" /></label>
          <button className="btn btn-ink pl-go" type="submit" disabled={state === "loading"}>{state === "loading" ? "Planning" : "Make the plan"}</button>
        </form>
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Finding support and resistance on the 1h and 4h charts</div>}
      {state === "ready" && d && !d.found && (
        <div className="sheet empty">{d.reason === "stablecoin" ? "That's a stablecoin; there's no trade to plan." : `No Solana token found for "${d.q.replace(/^\$/, "")}". Paste the contract address, or a symbol of a token CoinGecko lists on Solana.`}</div>
      )}

      {state === "ready" && d && p && (
        <article className="ck-report pl-report" aria-labelledby="pl-title">
          <header className="ck-head">
            <TokenLogo src={d.image} symbol={d.symbol} size={44} />
            <div className="ck-id">
              <h2 id="pl-title">{d.symbol} plan</h2>
              <span className="num">Entry {fmtPrice(d.entry)}{d.entryIsPrice ? " (current price)" : ` · now ${fmtPrice(d.price)}`}</span>
            </div>
            <div className="ck-score">
              <b className="num">{p.rr !== null ? `1 : ${p.rr.toFixed(1)}` : "-"}</b>
              <span>risk to reward</span>
            </div>
          </header>

          <div className="pl-size">
            <div><span>Buy</span><b className="num">{money(p.size)}</b><span className="faint num">{units(p.units)} {d.symbol}</span></div>
            <div><span>Loss if stopped</span><b className="num down">{money(p.stop.loss)}</b><span className="faint">{p.capped ? "less than your rule allows" : `${d.riskPct}% of ${money(d.bank)}`}</span></div>
            <div><span>Gain at both targets</span><b className="num up">{money(p.tp1.gain + p.tp2.gain)}</b><span className="faint">half sold at each</span></div>
          </div>

          <table className="pl-table">
            <caption className="sr-only">Take profit and stop levels</caption>
            <thead><tr><th>Step</th><th>Price</th><th>From entry</th><th className="hide-sm">Why this level</th></tr></thead>
            <tbody>
              <tr className="pl-tp"><td><b>Take profit 2</b><div className="faint">sell the rest</div></td><td className="num">{fmtPrice(p.tp2.price)}</td><td className="num up">{pct(p.tp2.pct)}</td><td className="hide-sm faint">{p.tp2.why}</td></tr>
              <tr className="pl-tp"><td><b>Take profit 1</b><div className="faint">sell half</div></td><td className="num">{fmtPrice(p.tp1.price)}</td><td className="num up">{pct(p.tp1.pct)}</td><td className="hide-sm faint">{p.tp1.why}</td></tr>
              <tr className="pl-entry"><td><b>Entry</b></td><td className="num">{fmtPrice(d.entry)}</td><td className="num">0%</td><td className="hide-sm faint">{d.entryIsPrice ? "current price" : "your entry"}</td></tr>
              <tr className="pl-stop"><td><b>Stop</b><div className="faint">sell everything</div></td><td className="num">{fmtPrice(p.stop.price)}</td><td className="num down">{pct(p.stop.pct)}</td><td className="hide-sm faint">{p.stop.why}</td></tr>
            </tbody>
          </table>

          <dl className="ck-context">
            <div><dt>Exit liquidity</dt><dd>{p.size > 0 && d.slippage.exit !== null ? `Selling the whole ${money(p.size)} at once moves the price ${slipTxt(d.slippage.exit)} in a pool with ${big(d.liquidity)}${d.slippage.exit < 2 ? "; that's fine." : "; sell in parts."}` : "No liquidity figure for this pool."}</dd></div>
            {d.read && <div><dt>Compass read</dt><dd>{d.read.strong ? "Strong " : ""}{d.read.dir === "bullish" ? "Buy" : d.read.dir === "bearish" ? "Sell" : "Neutral"} overall{d.read.tf4 ? `, ${d.read.tf4 === "bullish" ? "Buy" : d.read.tf4 === "bearish" ? "Sell" : "Neutral"} on 4h` : ""}</dd></div>}
          </dl>

          {d.warnings.length > 0 && <ul className="pl-warn" aria-label="Things to know">{d.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}

          <div className="ck-actions">
            <a className="btn btn-ink" href={d.links.jupiter} target="_blank" rel="noopener noreferrer">Buy on Jupiter</a>
            <button className="btn" onClick={watch}>Watch this position</button>
            <Link className="btn" href={`/check?q=${d.mint}&usd=${Math.round(p.size)}`}>Check before buying</Link>
            <button className="btn" onClick={copy}>{copied ? "Copied" : "Copy plan"}</button>
          </div>
          {watchMsg && <p className="banner" role="alert">{watchMsg}</p>}
          <p className="faint ck-foot">
            Levels are prices where the chart turned at least twice; they describe the past and are not a forecast. Slippage is an estimate from the
            deepest pool&apos;s liquidity; fees come on top. Data by CoinGecko API. Not financial advice.
          </p>
        </article>
      )}
    </>
  );
}

export default function PlanPage() {
  return <Suspense fallback={<div className="status loading">Loading</div>}><PlanInner /></Suspense>;
}
