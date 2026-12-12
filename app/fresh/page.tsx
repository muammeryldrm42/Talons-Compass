"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { TokenLogo } from "@/components/TokenLogo";
import { StarButton } from "@/components/StarButton";
import { fmtUsd, fmtPct } from "@/lib/format";
import { CapValue } from "@/components/CapValue";

type CheckState = "pass" | "warn" | "fail" | "unknown";
interface Check { key: string; label: string; state: CheckState; note: string }
interface Fresh {
  address: string; symbol: string; name: string; mint: string; image: string | null; priceUsd: number; change24h: number;
  volume24h: number; liquidity: number; buyers24: number; sellers24: number; ageHours: number | null;
  verdict: "safe" | "caution" | "danger"; checks: Check[]; gtScore: number | null; top10: number | null;
  read: { dir: string; strong: boolean; score: number; tf: Record<string, string | null> } | null;
}
interface Resp { tokens: Fresh[]; count: { safe: number; caution: number; danger: number }; scanned: number; listedSkipped: number; olderSkipped: number; at: string }

const TABS = [
  { key: "safe", label: "Passed every check" },
  { key: "caution", label: "Caution" },
  { key: "danger", label: "Failed" },
] as const;
const SORTS = [
  { key: "new", label: "Newest" },
  { key: "vol", label: "Most volume" },
  { key: "read", label: "Strongest Buy read" },
] as const;
const LABEL: Record<string, string> = { bullish: "Buy", bearish: "Sell", neutral: "Neutral" };
const COLOR: Record<string, string> = { bullish: "var(--buy)", bearish: "var(--sell)", neutral: "var(--neutral)" };
const MARK: Record<CheckState, string> = { pass: "✓", warn: "!", fail: "✕", unknown: "?" };
const TFS = ["15m", "1h", "4h", "1d"];

function age(h: number | null) {
  if (h === null) return "age unknown";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min old`;
  return `${Math.floor(h)}h old`;
}
function call(r: Fresh["read"]) { return r ? (r.strong ? `Strong ${LABEL[r.dir].toLowerCase()}` : LABEL[r.dir]) : null; }

export default function FreshPage() {
  const [d, setD] = useState<Resp | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"safe" | "caution" | "danger">("safe");
  const [sort, setSort] = useState<string>("new");

  useEffect(() => {
    document.title = "Fresh and safe | Talons Compass";
    fetch("/api/fresh").then(async (r) => {
      const x = await r.json();
      if (!r.ok) { setError(x.error || "request failed"); setState("error"); return; }
      setD(x); setState("ready");
      if (!x.count.safe && x.count.caution) setTab("caution");
    }).catch(() => { setError("Couldn't reach the server. Check your connection and reload."); setState("error"); });
  }, []);

  const list = useMemo(() => {
    if (!d) return [];
    const l = d.tokens.filter((t) => t.verdict === tab);
    if (sort === "vol") l.sort((a, b) => b.volume24h - a.volume24h);
    else if (sort === "read") l.sort((a, b) => (b.read?.score ?? -9) - (a.read?.score ?? -9));
    else l.sort((a, b) => (a.ageHours ?? 99) - (b.ageHours ?? 99));
    return l;
  }, [d, tab, sort]);

  const total = d ? d.tokens.length : 0;
  const headline = !d ? "New Solana tokens from the last 24 hours, checked before you look"
    : !total ? "No new Solana token with real trading in the last 24 hours"
    : d.count.safe ? `${d.count.safe} of ${total} new Solana tokens passed every safety check today`
    : `None of today's ${total} new Solana tokens passed every safety check`;

  return (
    <>
      <section className="tr-head">
        <h1>{headline}</h1>
        <p>
          Tokens whose first pool opened in the last 24 hours, with at least $10K of liquidity and $10K of 24 hour volume. Each one is checked
          for mint and freeze authority, honeypot flags, fake volume and how much the 10 largest real wallets hold. Tokens that pass get the Compass read
          as soon as they have enough chart history. Refreshed every 5 minutes.
        </p>
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Finding new pools and checking each token. This takes up to a minute on the first load.</div>}

      {d && (
        <>
          <div className="fr-bar">
            <div className="fr-tabs" role="tablist" aria-label="Safety result">
              {TABS.map((t) => (
                <button key={t.key} role="tab" aria-selected={tab === t.key} className={`fr-tab fr-${t.key} ${tab === t.key ? "on" : ""}`} onClick={() => setTab(t.key)}>
                  {t.label} <b>{d.count[t.key]}</b>
                </button>
              ))}
            </div>
            <label className="fr-sort"><span>Sort</span>
              <select value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
            </label>
          </div>

          {!list.length ? (
            <div className="sheet empty">
              {tab === "safe" ? "No new token passed every check right now. Look at Caution for tokens with one open question, or check back in a few minutes."
                : tab === "caution" ? "No token in caution right now." : "No token failed a check right now."}
            </div>
          ) : (
            <ul className="fr-list">
              {list.map((t) => (
                <li key={t.mint} className={`fr-card fr-v-${t.verdict}`}>
                  <div className="fr-top">
                    <TokenLogo src={t.image} symbol={t.symbol} size={36} />
                    <div className="fr-id">
                      <Link href={`/token/${t.mint}`} className="tok tok-link">{t.symbol}</Link>
                      <div className="tok-sub">{age(t.ageHours)}{t.gtScore !== null && <> · GT score {Math.round(t.gtScore)}</>}</div>
                    </div>
                    <div className="fr-px num">
                      <b><CapValue t={t} /></b>
                      <span className={t.change24h >= 0 ? "up" : "down"}>{fmtPct(t.change24h)}</span>
                    </div>
                    <StarButton mint={t.mint} pool={t.address} symbol={t.symbol} name={t.name} />
                  </div>

                  <ul className="fr-checks" aria-label="Safety checks">
                    {t.checks.map((c) => (
                      <li key={c.key} className={`fr-check fr-${c.state}`} title={c.note}>
                        <span aria-hidden="true">{MARK[c.state]}</span> {c.label}
                        <span className="sr-only">: {c.note}</span>
                      </li>
                    ))}
                  </ul>
                  {t.verdict !== "safe" && (
                    <p className="fr-why">{t.checks.filter((c) => c.state === "fail" || c.state === "warn" || c.state === "unknown").map((c) => c.note).join(". ")}.</p>
                  )}

                  <div className="fr-stats num">
                    <div><span>Liquidity</span><b>{fmtUsd(t.liquidity)}</b></div>
                    <div><span>24h volume</span><b>{fmtUsd(t.volume24h)}</b></div>
                    <div><span>Buyers / sellers</span><b>{t.buyers24.toLocaleString("en-US")} / {t.sellers24.toLocaleString("en-US")}</b></div>
                  </div>

                  <div className="fr-read">
                    {t.read ? (
                      <>
                        <span className="fr-call" style={{ background: COLOR[t.read.dir] }}>{call(t.read)} {t.read.score >= 0 ? "+" : ""}{t.read.score.toFixed(2)}</span>
                        <span className="fr-tfs">
                          {TFS.map((x) => <span key={x} className="fr-tf" title={`${x}: ${t.read!.tf[x] ? LABEL[t.read!.tf[x]!] : "not enough history yet"}`} style={{ background: t.read!.tf[x] ? COLOR[t.read!.tf[x]!] : "var(--rule)" }}>{x}</span>)}
                        </span>
                      </>
                    ) : (
                      <span className="faint">{t.verdict === "danger" ? "Not read: failed a safety check" : "Too new for a read"}</span>
                    )}
                    <Link href={`/token/${t.mint}`} className="btn fr-open">Open</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <p className="faint fr-foot">
            Scanned {d.scanned} new pools. Left out {d.listedSkipped} {d.listedSkipped === 1 ? "coin" : "coins"} CoinGecko already lists and {d.olderSkipped} {d.olderSkipped === 1 ? "token" : "tokens"} that launched earlier
            and only opened a new pool. Passing every check is not a guarantee: a team can still sell its tokens. Not financial advice.
            Updated {new Date(d.at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}. Data by CoinGecko API.
          </p>
        </>
      )}
    </>
  );
}
