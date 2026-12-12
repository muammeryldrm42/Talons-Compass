"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Token, fmtUsd, fmtPrice, fmtPct } from "@/lib/format";
import { CapValue } from "@/components/CapValue";
import type { Trader } from "@/lib/smart";
import { TokenLogo } from "@/components/TokenLogo";
import { CALL, DirResult } from "@/components/Reads";

const PICKS = ["WIF", "JUP", "TRUMP", "PENGU", "FARTCOIN", "POPCAT"];
const SORTS = [
  { key: "realized_pnl_usd_desc", label: "Realized profit" },
  { key: "unrealized_pnl_usd_desc", label: "Unrealized profit" },
  { key: "total_buy_usd_desc", label: "Biggest buyers" },
  { key: "total_sell_usd_desc", label: "Biggest sellers" },
  { key: "token_balance_desc", label: "Largest holders" },
];
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

interface Summary { count: number; holding: number; trimming: number; exited: number; unknown: number; realized: number; unrealized: number; stillInShare: number | null }
interface WalletData {
  address: string;
  totals: { realized: number | null; unrealized: number | null; tokens: number | null; value: number | null; holdings: number | null };
  tokens: { address: string; symbol: string; name: string | null; realized: number; unrealized: number | null; boughtUsd: number; soldUsd: number; buys: number; sells: number }[];
  holdings: { address: string; symbol: string; name: string | null; native: boolean; amount: number | null; price: number | null; value: number | null; change24h: number | null; reserve: number | null }[];
  trades: { time: string | null; kind: string; token: string; symbol: string | null; usd: number | null; tx: string | null; dex: string | null }[];
  partial: { pnl: boolean; balances: boolean; trades: boolean };
}

const short = (a: string) => `${a.slice(0, 4)}...${a.slice(-4)}`;
const pnl = (n: number | null) => (n === null ? "-" : Math.abs(n) < 0.5 ? "$0" : `${n >= 0 ? "+" : "-"}${fmtUsd(Math.abs(n))}`);
const pnlCls = (n: number | null) => (n === null || Math.abs(n) < 0.5 ? "faint" : n > 0 ? "up" : "down");
const ago = (iso: string | null) => {
  if (!iso) return "-";
  const m = (Date.now() - new Date(iso).getTime()) / 60000;
  if (!Number.isFinite(m)) return "-";
  return m < 60 ? `${Math.max(1, Math.round(m))}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};
const callLabel = (r: DirResult) => (r.overall.strong ? `Strong ${CALL[r.overall.dir].label.toLowerCase()}` : CALL[r.overall.dir].label);

function statusText(t: Trader) {
  if (t.status === "unknown" || t.kept === null) return { text: "-", cls: "faint" };
  const pct = Math.round(t.kept * 100);
  if (t.status === "holding") return { text: `Holding ${pct}%`, cls: "up" };
  if (t.status === "trimming") return { text: `Trimming, ${pct}% left`, cls: "lvl-warn" };
  return { text: "Exited", cls: "down" };
}

// Plain-language read of what the winners are doing, next to the Compass read
function insight(s: Summary, read: DirResult | null, sym: string): string {
  if (!s.count) return "";
  const known = s.count - s.unknown;
  if (!known) return "";
  const inCount = s.holding + s.trimming;
  const who = `${inCount} of the ${known} most profitable wallets`;
  const share = inCount / known;
  const mood = share >= 0.6 ? `${who} still hold ${sym}` : share <= 0.3 ? `Most winners have left ${sym}: only ${inCount} of ${known} still hold` : `The winners are split on ${sym}: ${who} still hold`;
  if (!read || !read.overall.tfAvailable) return `${mood}.`;
  const d = read.overall.dir;
  if (share >= 0.6 && d === "bullish") return `${mood}, and Compass reads ${callLabel(read)}. Winners and strategies agree.`;
  if (share <= 0.3 && d === "bearish") return `${mood}, and Compass reads ${callLabel(read)}. Winners and strategies agree.`;
  if (share >= 0.6 && d === "bearish") return `${mood}, but Compass reads ${callLabel(read)}. The winners are sitting through a weak trend.`;
  if (share <= 0.3 && d === "bullish") return `${mood}, while Compass reads ${callLabel(read)}. The trend looks up but early winners took profit.`;
  return `${mood}. Compass reads ${callLabel(read)}.`;
}

export default function SmartPage() {
  return <Suspense fallback={null}><Smart /></Suspense>;
}

function Smart() {
  const router = useRouter();
  const sp = useSearchParams();
  const [query, setQuery] = useState("");
  const [token, setToken] = useState<Token | null>(null);
  const [read, setRead] = useState<DirResult | null>(null);
  const [sort, setSort] = useState("realized_pnl_usd_desc");
  const [traders, setTraders] = useState<Trader[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [tState, setTState] = useState<"idle" | "finding" | "loading" | "ready" | "error">("idle");
  const [tError, setTError] = useState("");
  const [wallet, setWallet] = useState<string | null>(null);

  const setUrl = (mint: string | null, w: string | null) => {
    const q = new URLSearchParams();
    if (mint) q.set("token", mint);
    if (w) q.set("wallet", w);
    router.replace(`/smart${q.toString() ? `?${q}` : ""}`, { scroll: false });
  };

  const loadTraders = useCallback(async (mint: string, s: string) => {
    setTState("loading"); setTError("");
    try {
      const r = await fetch(`/api/smart?mint=${mint}&sort=${s}`);
      const d = await r.json();
      if (!r.ok) {
        setTError(d.missingKey ? "The CoinGecko API key is missing. Add COINGECKO_API_KEY to the server environment and redeploy."
          : /plan|upgrade|401|403|unauthori|forbidden/i.test(d.error || "") ? `Smart money needs a CoinGecko plan with onchain trader data (Analyst or higher). CoinGecko said: ${d.error}.`
          : `Couldn't load the top traders: ${d.error || "request failed"}.`);
        setTState("error"); return;
      }
      setTraders(d.traders || []); setSummary(d.summary || null); setTState("ready");
    } catch { setTError("Couldn't reach the server. Check your connection and try again."); setTState("error"); }
  }, []);

  const openToken = useCallback(async (q: string, keepWallet = false) => {
    const v = q.trim();
    if (!v) return;
    setTState("finding"); setTError(""); setTraders([]); setSummary(null); setRead(null);
    if (!keepWallet) setWallet(null);
    try {
      const r = await fetch(ADDR.test(v) ? `/api/universe?mint=${v}` : `/api/universe?resolve=${encodeURIComponent(v)}`);
      const d = await r.json();
      const t: Token | undefined = d.tokens?.[0];
      if (!r.ok || !t) { setTError(`No Solana token found for "${v}". Try its symbol or mint address.`); setTState("error"); setToken(null); return; }
      setToken(t); setSort("realized_pnl_usd_desc");
      if (!keepWallet) setUrl(t.mint, null);
      loadTraders(t.mint, "realized_pnl_usd_desc");
      fetch(`/api/direction?pool=${t.address}&mint=${t.mint}`).then(async (x) => { if (x.ok) { const dd = await x.json(); if (dd.overall?.tfAvailable) setRead(dd); } }).catch(() => {});
    } catch { setTError("Couldn't reach the server. Check your connection and try again."); setTState("error"); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadTraders]);

  useEffect(() => {
    document.title = "Smart money | Talons Compass";
    const t = sp.get("token"), w = sp.get("wallet");
    if (w && ADDR.test(w)) setWallet(w);
    if (t) openToken(t, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeSort = (s: string) => { if (!token) return; setSort(s); loadTraders(token.mint, s); };
  const openWallet = (a: string) => { setWallet(a); setUrl(token?.mint || null, a); setTimeout(() => document.getElementById("wallet-view")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };

  const line = token && summary ? insight(summary, read, token.symbol) : "";

  return (
    <>
      <section className="tr-head">
        <h1>{token && line ? line : "Who is making money on a token, and are they still in?"}</h1>
        <p>
          The most profitable wallets on any Solana token: what they made, what they paid, and whether they still hold or have sold. Open a wallet to
          see its profit and loss, what it holds now with the Compass read on each, and its latest trades.
        </p>
        <form className="sm-search" onSubmit={(e) => { e.preventDefault(); openToken(query); }}>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Token symbol or mint, for example WIF" aria-label="Token symbol or mint address" />
          <button className="btn btn-ink" type="submit">Find traders</button>
        </form>
        <div className="sm-picks" aria-label="Popular tokens">
          {PICKS.map((p) => <button key={p} className="btn sm-pick" onClick={() => { setQuery(p); openToken(p); }}>{p}</button>)}
        </div>
      </section>

      {tState === "error" && <div className="banner" role="alert">{tError}</div>}
      {(tState === "finding" || tState === "loading") && <div className="status loading">{tState === "finding" ? "Finding the token" : "Reading the top traders from CoinGecko"}</div>}

      {token && (tState === "ready" || tState === "loading") && (
        <section className="sm-token">
          <div className="sm-token-head">
            <TokenLogo src={token.image} symbol={token.symbol} size={36} />
            <div>
              <Link href={`/token/${token.mint}`} className="sm-sym">{token.symbol}</Link>
              <div className="faint sm-sub">MC <CapValue t={token} /> <span className={token.change24h >= 0 ? "up" : "down"}>{fmtPct(token.change24h)}</span>{read && <> · Compass <b style={{ color: CALL[read.overall.dir].color }}>{callLabel(read)}</b></>}</div>
            </div>
          </div>
          {summary && summary.count > 0 && (
            <div className="tr-stats num sm-stats">
              <div><span>Top {summary.count} winners made</span><b className="up">{pnl(summary.realized)}</b></div>
              <div><span>Still holding</span><b className="up">{summary.holding}</b></div>
              <div><span>Trimming</span><b className="lvl-warn">{summary.trimming}</b></div>
              <div><span>Exited</span><b className="down">{summary.exited}</b></div>
              <div><span>Their open profit</span><b className={pnlCls(summary.unrealized)}>{pnl(summary.unrealized)}</b></div>
            </div>
          )}
        </section>
      )}

      {token && tState === "ready" && traders.length === 0 && (
        <div className="sheet empty">
          CoinGecko has no trader data for {token.symbol}. Trader data covers tokens created after September 1, 2023, and leaves out stablecoins and
          wrapped SOL. Try a newer token such as {PICKS.slice(0, 3).join(", ")}.
        </div>
      )}

      {token && traders.length > 0 && (
        <>
          <div className="map-controls">
            <div className="seg" role="group" aria-label="Sort traders">
              {SORTS.map((s) => <button key={s.key} className={sort === s.key ? "on" : ""} onClick={() => changeSort(s.key)}>{s.label}</button>)}
            </div>
          </div>
          <div className="sheet">
            <table className="grid sm-table">
              <thead>
                <tr>
                  <th>Wallet</th>
                  <th>Realized</th>
                  <th className="hide-sm">Unrealized</th>
                  <th className="hide-sm">Avg buy</th>
                  <th className="hide-sm">Avg sell</th>
                  <th className="hide-sm">Bought, sold</th>
                  <th>Now</th>
                </tr>
              </thead>
              <tbody>
                {traders.map((t, i) => {
                  const s = statusText(t);
                  return (
                    <tr key={t.address} className={`row ${wallet === t.address ? "sm-on" : ""}`} tabIndex={0} onClick={() => openWallet(t.address)} onKeyDown={(e) => { if (e.key === "Enter") openWallet(t.address); }}>
                      <td>
                        <div className="tok"><span className="faint sm-rank">{i + 1}</span> {t.label || t.name || short(t.address)}</div>
                        <div className="tok-sub">{(t.label || t.name) ? short(t.address) : ""}{t.type && t.type !== "wallet" ? ` ${t.type}` : ""}</div>
                      </td>
                      <td className={`num ${pnlCls(t.realized)}`}>{pnl(t.realized)}</td>
                      <td className={`num hide-sm ${pnlCls(t.unrealized)}`}>{pnl(t.unrealized)}</td>
                      <td className="num hide-sm">{t.avgBuy ? fmtPrice(t.avgBuy) : "-"}</td>
                      <td className="num hide-sm">{t.avgSell ? fmtPrice(t.avgSell) : "-"}</td>
                      <td className="num hide-sm">{fmtUsd(t.boughtUsd)}<div className="tok-sub">sold {fmtUsd(t.soldUsd)}</div></td>
                      <td className={`num ${s.cls}`}>{s.text}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="faint tr-note">
            &quot;Now&quot; compares what each wallet still holds with what it bought: Holding means it kept half or more, Trimming that it sold more than half,
            Exited that almost nothing is left. Click a wallet to open it. Trader data is CoinGecko onchain data (beta).
          </p>
        </>
      )}

      {wallet && <WalletView address={wallet} onClose={() => { setWallet(null); setUrl(token?.mint || null, null); }} />}
    </>
  );
}

function WalletView({ address, onClose }: { address: string; onClose: () => void }) {
  const [d, setD] = useState<WalletData | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [err, setErr] = useState("");
  const [reads, setReads] = useState<Record<string, DirResult | "none" | "loading">>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    setState("loading"); setD(null); setReads({});
    fetch(`/api/smart?wallet=${address}`).then(async (r) => {
      const x = await r.json();
      if (!alive) return;
      if (!r.ok) { setErr(x.error || "request failed"); setState("error"); return; }
      setD(x); setState("ready");
      // Compass reads for the biggest holdings that trade on a real pool
      const picks = (x.holdings as WalletData["holdings"]).filter((h) => !h.native && (h.reserve ?? 0) >= 50_000).slice(0, 8);
      setReads(Object.fromEntries(picks.map((h) => [h.address, "loading"])));
      for (const h of picks) {
        (async () => {
          try {
            const u = await (await fetch(`/api/universe?mint=${h.address}`)).json();
            const t = u.tokens?.[0];
            if (!t) { if (alive) setReads((p) => ({ ...p, [h.address]: "none" })); return; }
            const rr = await fetch(`/api/direction?pool=${t.address}&mint=${h.address}`);
            const dd = rr.ok ? await rr.json() : null;
            if (alive) setReads((p) => ({ ...p, [h.address]: dd?.overall?.tfAvailable ? dd : "none" }));
          } catch { if (alive) setReads((p) => ({ ...p, [h.address]: "none" })); }
        })();
      }
    }).catch(() => { if (alive) { setErr("couldn't reach the server"); setState("error"); } });
    return () => { alive = false; };
  }, [address]);

  const readList = Object.values(reads).filter((r): r is DirResult => typeof r === "object");
  const buys = readList.filter((r) => r.overall.dir === "bullish").length;
  const sells = readList.filter((r) => r.overall.dir === "bearish").length;

  return (
    <section id="wallet-view" className="sm-wallet" aria-label="Wallet">
      <div className="sm-wallet-head">
        <div>
          <h2 className="tr-h2">Wallet {short(address)}</h2>
          <div className="sm-wallet-links">
            <button className="btn sm-mini" onClick={() => { navigator.clipboard?.writeText(address).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); }}>{copied ? "Copied" : "Copy address"}</button>
            <a className="btn sm-mini" href={`https://solscan.io/account/${address}`} target="_blank" rel="noopener noreferrer nofollow">Solscan</a>
            <Link className="btn sm-mini" href={`/wallet?address=${address}`}>Read in Wallet tab</Link>
          </div>
        </div>
        <button className="btn sm-mini" onClick={onClose} aria-label="Close wallet">Close</button>
      </div>

      {state === "loading" && <p className="faint loading">Loading profit and loss, holdings and trades</p>}
      {state === "error" && <p className="faint">Couldn&apos;t load this wallet: {err}.</p>}
      {state === "ready" && d && (
        <>
          <div className="tr-stats num">
            <div><span>Realized profit on Solana</span><b className={pnlCls(d.totals.realized)}>{pnl(d.totals.realized)}</b></div>
            <div><span>Unrealized</span><b className={pnlCls(d.totals.unrealized)}>{pnl(d.totals.unrealized)}</b></div>
            <div><span>Holdings now</span><b>{d.totals.value !== null ? fmtUsd(d.totals.value) : "-"}</b></div>
            <div><span>Tokens traded</span><b>{d.totals.tokens ?? "-"}</b></div>
            {readList.length > 0 && <div><span>Holdings by Compass read</span><b><span className="up">{buys} Buy</span> <span className="down">{sells} Sell</span></b></div>}
          </div>

          <div className="sm-cols">
            <div>
              <h3 className="sm-h3">Holds now</h3>
              {d.partial.balances && <p className="faint">Holdings couldn&apos;t be loaded.</p>}
              {!d.partial.balances && d.holdings.length === 0 && <p className="faint">No token worth $1 or more.</p>}
              <ul className="sm-list">
                {d.holdings.map((h) => {
                  const r = reads[h.address];
                  return (
                    <li key={h.address || h.symbol}>
                      <span className="sm-l"><b>{h.symbol}</b><span className="faint">{h.value !== null ? fmtUsd(h.value) : "-"}</span></span>
                      <span className="sm-r">
                        {r === "loading" ? <span className="faint">reading</span> : typeof r === "object" ? <span className="sm-read" style={{ color: CALL[r.overall.dir].color }}>{callLabel(r)}</span> : null}
                        {!h.native && h.address && <Link href={`/token/${h.address}`} className="sm-open" aria-label={`Open ${h.symbol}`}>Open</Link>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div>
              <h3 className="sm-h3">Most profitable tokens</h3>
              {d.partial.pnl && <p className="faint">Profit and loss couldn&apos;t be loaded.</p>}
              <ul className="sm-list">
                {d.tokens.map((t) => (
                  <li key={t.address}>
                    <span className="sm-l"><b>{t.symbol}</b><span className="faint">{t.buys} buys, {t.sells} sells</span></span>
                    <span className={`sm-r num ${pnlCls(t.realized)}`}>{pnl(t.realized)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="sm-h3">Last 7 days of trades</h3>
              {d.partial.trades && <p className="faint">Trades couldn&apos;t be loaded.</p>}
              {!d.partial.trades && d.trades.length === 0 && <p className="faint">No trades in the last 7 days.</p>}
              <ul className="sm-list">
                {d.trades.map((t, i) => (
                  <li key={(t.tx || "") + i}>
                    <span className="sm-l"><b className={t.kind === "buy" ? "up" : "down"}>{t.kind === "buy" ? "Bought" : "Sold"} {t.symbol || short(t.token || "unknown")}</b><span className="faint">{ago(t.time)}{t.dex ? `, ${t.dex}` : ""}</span></span>
                    <span className="sm-r num">{t.usd !== null ? fmtUsd(t.usd) : "-"}{t.tx && <a href={`https://solscan.io/tx/${t.tx}`} target="_blank" rel="noopener noreferrer nofollow" className="sm-open">Tx</a>}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
