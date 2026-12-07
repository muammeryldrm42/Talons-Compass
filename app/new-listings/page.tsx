"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { TokenLogo } from "@/components/TokenLogo";
import { fmtPrice } from "@/lib/format";

type St = "pass" | "warn" | "fail" | "unknown";
interface Row {
  id: string; symbol: string; name: string; mint: string; listedAt: string; image: string | null;
  price: number | null; marketCap: number | null; volume24h: number | null; change1h: number | null; change24h: number | null;
  gtScore: number | null; top10: number | null; checks: { mint: St; freeze: St; honeypot: St; top10: St }; verdict: "safe" | "caution" | "danger";
}
interface Read { dir: string; strong: boolean }
type ReadState = Read | "none" | "loading";

const WINDOWS = [{ key: 1, label: "24 hours" }, { key: 3, label: "3 days" }, { key: 7, label: "7 days" }] as const;
const CHECKS: { key: keyof Row["checks"]; label: string }[] = [
  { key: "mint", label: "Mint" }, { key: "freeze", label: "Freeze" }, { key: "honeypot", label: "Sellable" }, { key: "top10", label: "Top 10" },
];
const NOTE: Record<string, Record<St, string>> = {
  mint: { pass: "Mint authority revoked", fail: "Someone can still mint new tokens", warn: "", unknown: "Mint authority not reported" },
  freeze: { pass: "Freeze authority revoked", fail: "Someone can freeze holders' tokens", warn: "", unknown: "Freeze authority not reported" },
  honeypot: { pass: "Not flagged as a honeypot", fail: "Flagged as a honeypot", warn: "", unknown: "Honeypot check not reported" },
  top10: { pass: "10 largest real wallets hold under 30%", warn: "10 largest real wallets hold 30% to 50%", fail: "10 largest real wallets hold half or more", unknown: "Holder list not available" },
};
const MARK: Record<St, string> = { pass: "✓", warn: "!", fail: "✕", unknown: "?" };
const LABEL: Record<string, string> = { bullish: "Buy", bearish: "Sell", neutral: "Neutral" };
const COLOR: Record<string, string> = { bullish: "var(--buy)", bearish: "var(--sell)", neutral: "var(--neutral)" };

const pct = (n: number | null) => (n === null ? "-" : `${n >= 0 ? "+" : ""}${n.toFixed(Math.abs(n) >= 100 ? 0 : 1)}%`);
const usd = (n: number | null) => (n === null || n === 0 ? "-" : n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${(n / 1e3).toFixed(0)}K`);
function ago(iso: string) {
  const h = (Date.now() - Date.parse(iso)) / 3.6e6;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min ago`;
  if (h < 48) return `${Math.floor(h)}h ago`;
  return `${Math.floor(h / 24)} days ago`;
}

export default function NewListingsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [meta, setMeta] = useState<{ scanned: number; at: string } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [reads, setReads] = useState<Record<string, ReadState>>({});
  const [days, setDays] = useState(7);
  const [safeOnly, setSafeOnly] = useState(false);

  useEffect(() => {
    document.title = "New on CoinGecko | Talons Compass";
    fetch("/api/new-listings").then(async (r) => {
      const x = await r.json();
      if (!r.ok) { setError(x.error || "request failed"); setState("error"); return; }
      const list: Row[] = x.tokens || [];
      setRows(list); setMeta({ scanned: x.scanned, at: x.at }); setState("ready");
      let i = 0;
      const worker = async () => {
        while (i < list.length) {
          const t = list[i++];
          setReads((m) => ({ ...m, [t.mint]: "loading" }));
          try {
            const b = await (await fetch(`/api/badge?q=${t.mint}`)).json();
            setReads((m) => ({ ...m, [t.mint]: b?.found && b.read ? { dir: b.read.dir, strong: b.read.strong } : "none" }));
          } catch { setReads((m) => ({ ...m, [t.mint]: "none" })); }
        }
      };
      Promise.all(Array.from({ length: 4 }, worker));
    }).catch(() => { setError("Couldn't reach the server. Check your connection and reload."); setState("error"); });
  }, []);

  const shown = useMemo(() => rows.filter((r) => Date.now() - Date.parse(r.listedAt) <= days * 86400_000 && (!safeOnly || r.verdict === "safe")), [rows, days, safeOnly]);
  const inDay = rows.filter((r) => Date.now() - Date.parse(r.listedAt) <= 86400_000).length;
  const safe = rows.filter((r) => r.verdict === "safe").length;

  return (
    <>
      <section className="tr-head">
        <h1>{state === "ready" ? (rows.length ? `CoinGecko listed ${rows.length} new Solana ${rows.length === 1 ? "token" : "tokens"} in the last 7 days` : "No new Solana token on CoinGecko in the last 7 days") : "New Solana tokens on CoinGecko"}</h1>
        <p>
          {state === "ready" && rows.length ? `${inDay} in the last 24 hours, ${safe} passed every safety check. ` : ""}
          A CoinGecko listing is often a token&apos;s first wave of wider attention. Each one here is a Solana-native token from CoinGecko&apos;s newest listings,
          with its price, market cap, a safety check and the Compass read.
        </p>
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Checking CoinGecko&apos;s newest listings</div>}

      {state === "ready" && (
        <>
          <div className="fr-bar">
            <div className="fr-tabs" role="tablist" aria-label="Listed within">
              {WINDOWS.map((w) => <button key={w.key} role="tab" aria-selected={days === w.key} className={`fr-tab ${days === w.key ? "on" : ""}`} onClick={() => setDays(w.key)}>{w.label}</button>)}
            </div>
            <label className="scr-check nl-filter"><input type="checkbox" checked={safeOnly} onChange={(e) => setSafeOnly(e.target.checked)} /> Passed every check only</label>
          </div>

          {!shown.length ? (
            <div className="sheet empty">{rows.length ? "No listing matches. Widen the time window or show tokens with open checks too." : "CoinGecko hasn't listed a Solana-native token in the last 7 days. Check back later."}</div>
          ) : (
            <div className="sheet dx-table">
              <table className="grid">
                <caption className="sr-only">New Solana listings on CoinGecko</caption>
                <thead>
                  <tr><th>Token</th><th>Listed</th><th className="hide-sm">Price</th><th className="hide-sm">24h</th><th className="hide-sm">Market cap</th><th className="hide-sm">Volume</th><th className="hide-sm">Safety</th><th>Read</th></tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const rd = reads[r.mint];
                    return (
                      <tr key={r.id} className={`nl-${r.verdict}`}>
                        <td>
                          <div className="tok-cell">
                            <TokenLogo src={r.image} symbol={r.symbol} size={26} />
                            <div><Link href={`/token/${r.mint}`} className="tok tok-link">{r.symbol}</Link><div className="tok-sub">{r.name}</div><div className={`nl-v nl-v-${r.verdict}`}>{r.verdict === "safe" ? "Passed every check" : r.verdict === "danger" ? `Failed: ${CHECKS.filter((c) => r.checks[c.key] === "fail").map((c) => c.label.toLowerCase()).join(", ")}` : "Some checks open"}</div></div>
                          </div>
                        </td>
                        <td className="faint">{ago(r.listedAt)}</td>
                        <td className="num hide-sm">{r.price === null ? "-" : fmtPrice(r.price)}</td>
                        <td className={`num hide-sm ${(r.change24h ?? 0) >= 0 ? "up" : "down"}`}>{pct(r.change24h)}</td>
                        <td className="num hide-sm">{usd(r.marketCap)}</td>
                        <td className="num hide-sm">{usd(r.volume24h)}</td>
                        <td className="hide-sm">
                          <ul className="fr-checks" aria-label="Safety checks">
                            {CHECKS.map((c) => (
                              <li key={c.key} className={`fr-check fr-${r.checks[c.key]}`} title={NOTE[c.key][r.checks[c.key]]}>
                                <span aria-hidden="true">{MARK[r.checks[c.key]]}</span> {c.label}<span className="sr-only">: {NOTE[c.key][r.checks[c.key]]}</span>
                              </li>
                            ))}
                          </ul>
                        </td>
                        <td>
                          {rd === "loading" || rd === undefined ? <span className="faint loading">Reading</span>
                            : rd === "none" ? <span className="faint">Too new</span>
                            : <span className="fr-call" style={{ background: COLOR[rd.dir] }}>{rd.strong ? `Strong ${LABEL[rd.dir].toLowerCase()}` : LABEL[rd.dir]}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="faint fr-foot">
            From CoinGecko&apos;s {meta?.scanned ?? 0} newest listings of the last 7 days on every chain, kept to tokens whose home chain is Solana, without
            stablecoins and wrapped tokens. A listing is not an endorsement and the safety checks are not a guarantee. Updated{" "}
            {meta ? new Date(meta.at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "-"}. Data by CoinGecko API. Not financial advice.
          </p>
        </>
      )}
    </>
  );
}
