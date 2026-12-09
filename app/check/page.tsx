"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { TokenLogo } from "@/components/TokenLogo";
import { fmtPrice } from "@/lib/format";
import { useFlip, flipSentence, flipWord } from "@/components/FlipBox";

type St = "pass" | "warn" | "fail" | "unknown";
interface Check { key: string; label: string; state: St; value: string; note: string }
interface Report {
  found: boolean; q: string; reason?: string; amount: number; symbol: string; name: string; mint: string; pool: string; image: string | null;
  price: number; change24h: number; volume24h: number; gtScore: number | null; checks: Check[]; passed: number; total: number;
  verdict: "clear" | "some-questions" | "concerns" | "red-flags";
  levels: { support: { price: number; pct: number } | null; resistance: { price: number; pct: number } | null };
  ageDays: number | null; listed: boolean; news: { title: string; url: string | null; at: string | null } | null;
  links: { compass: string; jupiter: string; report: string };
}

const SIZES = [100, 500, 1000, 5000];
const MARK: Record<St, string> = { pass: "✓", warn: "!", fail: "✕", unknown: "?" };
const VERDICT: Record<Report["verdict"], string> = {
  "clear": "No red flags found",
  "some-questions": "No red flags, a few open questions",
  "concerns": "Some real concerns",
  "red-flags": "Red flags: read the failed checks before buying",
};
const pct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(Math.abs(n) >= 100 ? 0 : 1)}%`;
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function age(d: number | null) {
  if (d === null) return "Pool age unknown";
  if (d < 1) { const h = Math.max(1, Math.round(d * 24)); return `Deepest pool opened ${h} ${h === 1 ? "hour" : "hours"} ago`; }
  if (d < 60) return `Deepest pool opened ${Math.round(d)} days ago`;
  return `Deepest pool opened ${Math.round(d / 30)} months ago`;
}

function CheckInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState(sp.get("q") || "");
  const [usd, setUsd] = useState(Number(sp.get("usd")) || 500);
  const [d, setD] = useState<Report | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const run = async (query: string, amount: number) => {
    const t = query.trim();
    if (!t) return;
    setState("loading"); setError(""); setD(null);
    router.replace(`/check?q=${encodeURIComponent(t)}&usd=${amount}`, { scroll: false });
    try {
      const r = await fetch(`/api/check?q=${encodeURIComponent(ADDR.test(t) ? t : `$${t.replace(/^\$/, "").toUpperCase()}`)}&usd=${amount}`);
      const x = await r.json();
      if (!r.ok) { setError(x.error || "request failed"); setState("error"); return; }
      setD(x); setState("ready");
      document.title = x.found ? `${x.symbol} check | Talons Compass` : "Check before buying | Talons Compass";
    } catch { setError("Couldn't reach the server. Check your connection and try again."); setState("error"); }
  };

  useEffect(() => {
    document.title = "Check before buying | Talons Compass";
    if (sp.get("q")) run(sp.get("q")!, Number(sp.get("usd")) || 500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flip = useFlip(d?.found ? d.pool : null, d?.mint || "");
  const fo = flip.state === "ready" && flip.data?.overall.ok ? flip.data.overall : null;

  const copy = () => {
    if (!d || !d.found) return;
    const lines = [
      `${d.symbol} check for a ${"$" + d.amount.toLocaleString("en-US")} buy: ${d.passed} of ${d.total} passed. ${VERDICT[d.verdict]}.`,
      ...d.checks.filter((c) => c.state !== "pass").map((c) => `${MARK[c.state]} ${c.label}: ${c.value}`),
      ...(fo && flip.data ? [`Flip prices: the read is ${flipWord(fo.dir)}. ${flipSentence(fo, flip.data.range)}`] : []),
      d.links.report,
    ];
    navigator.clipboard?.writeText(lines.join("\n")).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }).catch(() => {});
  };

  return (
    <>
      <section className="tr-head">
        <h1>Check a token before you buy</h1>
        <p>Paste a contract address or a symbol and the size of your trade. You get one report: safety, holders, liquidity, what your trade does to the price, smart money and the Compass read.</p>
        <form className="ck-form" onSubmit={(e) => { e.preventDefault(); run(q, usd); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Contract address or symbol, like WIF" aria-label="Token contract address or symbol" autoFocus={!sp.get("q")} spellCheck={false} />
          <div className="ck-size" role="group" aria-label="Trade size in US dollars">
            {SIZES.map((s) => <button type="button" key={s} className={usd === s ? "on" : ""} aria-pressed={usd === s} onClick={() => setUsd(s)}>${s.toLocaleString("en-US")}</button>)}
            <label className="ck-custom"><span className="sr-only">Other amount in dollars</span>$<input type="number" min={1} max={10000000} value={usd} onChange={(e) => setUsd(Math.max(1, Math.round(Number(e.target.value) || 0)))} /></label>
          </div>
          <button className="btn btn-ink" type="submit" disabled={state === "loading"}>{state === "loading" ? "Checking" : "Check"}</button>
        </form>
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Running the checks: safety, holders, liquidity, smart money and the read</div>}
      {state === "ready" && d && !d.found && (
        <div className="sheet empty">
          {d.reason === "stablecoin" ? "That's a stablecoin; there's nothing to check." : `No Solana token found for "${d.q.replace(/^\$/, "")}". Paste the contract address, or a symbol of a token CoinGecko lists on Solana.`}
        </div>
      )}

      {state === "ready" && d && d.found && (
        <article className={`ck-report ck-${d.verdict}`} aria-labelledby="ck-title">
          <header className="ck-head">
            <TokenLogo src={d.image} symbol={d.symbol} size={44} />
            <div className="ck-id">
              <h2 id="ck-title">{d.symbol} <span className="faint">{d.name !== d.symbol ? d.name : ""}</span></h2>
              <span className="num">{fmtPrice(d.price)} <span className={d.change24h >= 0 ? "up" : "down"}>{pct(d.change24h)}</span></span>
            </div>
            <div className="ck-score">
              <b className="num">{d.passed}/{d.total}</b>
              <span>checks passed</span>
            </div>
          </header>
          <p className="ck-verdict">{VERDICT[d.verdict]}.</p>
          {d.verdict !== "clear" && (
            <p className="ck-why">
              {(["fail", "warn", "unknown"] as St[]).map((st) => {
                const l = d.checks.filter((c) => c.state === st).map((c) => c.label.charAt(0).toLowerCase() + c.label.slice(1));
                return l.length ? <span key={st}><b>{st === "fail" ? "Failed" : st === "warn" ? "Caution" : "Not reported"}:</b> {l.join(", ")}. </span> : null;
              })}
            </p>
          )}

          <ul className="ck-list">
            {d.checks.map((c) => (
              <li key={c.key} className={`ck-row ck-${c.state}`}>
                <span className="ck-mark" aria-hidden="true">{MARK[c.state]}</span>
                <div className="ck-text">
                  <b>{c.label}</b>
                  <span className="faint">{c.note}</span>
                </div>
                <span className="ck-val num">{c.value}<span className="sr-only">, {c.state === "pass" ? "passed" : c.state === "fail" ? "failed" : c.state === "warn" ? "caution" : "unknown"}</span></span>
              </li>
            ))}
          </ul>

          <dl className="ck-context">
            <div>
              <dt>On the 1h chart</dt>
              <dd>
                {d.levels.resistance ? `Resistance ${fmtPrice(d.levels.resistance.price)} (${pct(d.levels.resistance.pct)})` : "No resistance repeats above"}
                {" · "}
                {d.levels.support ? `support ${fmtPrice(d.levels.support.price)} (${pct(d.levels.support.pct)})` : "no support repeats below"}
              </dd>
            </div>
            <div>
              <dt>Flip prices</dt>
              <dd>
                {fo && flip.data ? <>The overall read is {flipWord(fo.dir)}. {flipSentence(fo, flip.data.range)}</>
                  : flip.state === "error" ? <span className="faint">Couldn&apos;t work them out right now</span>
                  : <span className="faint loading">Running every strategy again at other prices</span>}
              </dd>
            </div>
            <div><dt>Age and listing</dt><dd>{age(d.ageDays)} · {d.listed ? "Listed on CoinGecko" : "Not listed on CoinGecko"}{d.gtScore !== null ? ` · GeckoTerminal score ${Math.round(d.gtScore)}` : ""}</dd></div>
            {d.news && <div><dt>Latest news</dt><dd>{d.news.url ? <a href={d.news.url} target="_blank" rel="noopener noreferrer">{d.news.title}</a> : d.news.title}{d.news.at ? <span className="faint"> · {new Date(d.news.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span> : null}</dd></div>}
          </dl>

          <div className="ck-actions">
            <a className="btn btn-ink" href={d.links.jupiter} target="_blank" rel="noopener noreferrer">Buy on Jupiter</a>
            <Link className="btn" href={`/plan?q=${d.mint}`}>Plan this trade</Link>
            <Link className="btn" href={`/token/${d.mint}`}>Open in Compass</Link>
            <button className="btn" onClick={copy}>{copied ? "Copied" : "Copy report"}</button>
          </div>
          <p className="faint ck-foot">
            Not checked: sniper and bundle wallets, which CoinGecko doesn&apos;t report. Passing every check is not a guarantee. Price impact is an estimate
            from the deepest pool&apos;s liquidity. Data by CoinGecko API. Not financial advice.
          </p>
        </article>
      )}
    </>
  );
}

export default function CheckPage() {
  return <Suspense fallback={<div className="status loading">Loading</div>}><CheckInner /></Suspense>;
}
