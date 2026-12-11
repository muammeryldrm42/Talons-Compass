"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Dir } from "@/lib/direction";
import { fmtUsd, fmtPrice } from "@/lib/format";
import { CompassDial } from "@/components/Compass";
import { StarButton } from "@/components/StarButton";
import { TokenLogo } from "@/components/TokenLogo";
import { RowState, hasRead, TfCell, OverallCell, CALL } from "@/components/Reads";

const TFS = ["15m", "1h", "4h", "1d"] as const;
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const CONCURRENCY = 4;

interface Holding {
  mint: string; symbol: string; name: string; amount: number;
  priceUsd: number; valueUsd: number; pool: string | null; image?: string | null; program: string;
}
interface WalletData {
  address: string; holdings: Holding[]; totalUsd: number;
  hidden: { belowMin: number; unpriced: number; overLimit: number; notPriced?: number };
}

// Browser wallets that expose the standard connect() API
type Provider = { connect: () => Promise<any>; publicKey?: { toString(): string } };
function findWallets(): { name: string; provider: Provider }[] {
  if (typeof window === "undefined") return [];
  const w = window as any;
  const out: { name: string; provider: Provider }[] = [];
  const phantom = w.phantom?.solana ?? (w.solana?.isPhantom ? w.solana : null);
  if (phantom) out.push({ name: "Phantom", provider: phantom });
  if (w.solflare?.connect) out.push({ name: "Solflare", provider: w.solflare });
  if (w.backpack?.connect) out.push({ name: "Backpack", provider: w.backpack });
  return out;
}

const fmtAmount = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(2)}K` : n >= 1 ? n.toFixed(2) : n.toPrecision(3);
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

export default function WalletPage() {
  const [input, setInput] = useState("");
  const [wallets, setWallets] = useState<{ name: string; provider: Provider }[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<WalletData | null>(null);
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const router = useRouter();
  const runId = useRef(0);

  const readHoldings = useCallback(async (list: Holding[], id: number) => {
    const queue = list.filter((h) => h.pool);
    let i = 0;
    const worker = async () => {
      while (i < queue.length && id === runId.current) {
        const h = queue[i++];
        setRows((r) => ({ ...r, [h.mint]: { status: "loading" } }));
        try {
          const res = await fetch(`/api/direction?pool=${h.pool}&mint=${h.mint}`);
          const d = await res.json();
          if (id !== runId.current) return;
          setRows((r) => ({ ...r, [h.mint]: res.ok ? { status: "done", data: d } : { status: "error", error: d.error || "Request failed" } }));
        } catch {
          if (id === runId.current) setRows((r) => ({ ...r, [h.mint]: { status: "error", error: "Network error" } }));
        }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  }, []);

  const load = useCallback(async (address: string) => {
    const a = address.trim();
    if (!ADDR.test(a)) { setError("That doesn't look like a Solana address. Paste a wallet address or connect a wallet."); return; }
    const id = ++runId.current;
    setLoading(true); setError(""); setData(null); setRows({}); setInput(a);
    try { window.history.replaceState(null, "", `/wallet?address=${a}`); } catch { /* ignore */ }
    try {
      const r = await fetch(`/api/wallet?address=${a}`);
      const d = await r.json();
      if (id !== runId.current) return;
      if (!r.ok) {
        setError(d.missingKey ? "The CoinGecko API key is missing on the server." : `Couldn't read this wallet: ${String(d.error || "request failed").replace(/\.$/, "")}.`);
        setLoading(false);
        return;
      }
      setData(d);
      setRows(Object.fromEntries((d.holdings as Holding[]).filter((h) => h.pool).map((h) => [h.mint, { status: "queued" } as RowState])));
      setLoading(false);
      readHoldings(d.holdings, id);
    } catch {
      if (id === runId.current) { setError("Couldn't reach the server. Check your connection and try again."); setLoading(false); }
    }
  }, [readHoldings]);

  useEffect(() => {
    setWallets(findWallets());
    const a = new URLSearchParams(window.location.search).get("address");
    if (a) load(a);
  }, [load]);

  const connect = async (p: Provider) => {
    try {
      const res = await p.connect();
      const pk = (res?.publicKey ?? p.publicKey)?.toString();
      if (pk) load(pk);
      else setError("The wallet didn't share an address. Try again or paste the address.");
    } catch {
      setError("Connection was cancelled in the wallet.");
    }
  };

  // Value-weighted wallet read
  const holdings = data?.holdings || [];
  const total = data?.totalUsd || 0;
  const shown = holdings.reduce((a, h) => a + h.valueUsd, 0);
  const expo: Record<Dir | "unread", number> = { bullish: 0, bearish: 0, neutral: 0, unread: 0 };
  let wSum = 0, wScore = 0;
  holdings.forEach((h) => {
    const row = rows[h.mint];
    if (hasRead(row)) {
      const o = row!.data!.overall;
      expo[o.dir] += h.valueUsd;
      wSum += h.valueUsd; wScore += o.score * h.valueUsd;
    } else expo.unread += h.valueUsd;
  });
  const score = wSum ? wScore / wSum : 0;
  const pending = holdings.filter((h) => h.pool && (rows[h.mint]?.status === "queued" || rows[h.mint]?.status === "loading")).length;
  // "Split" only when Buy and Sell holdings pull against each other; otherwise the middle is a Neutral read
  const lean = score >= 0.15 ? "leans Buy" : score <= -0.15 ? "leans Sell" : expo.bullish && expo.bearish ? "is split" : "reads Neutral";
  const pct = (v: number) => (shown ? (v / shown) * 100 : 0);

  return (
    <>
      <section className="hero">
        <CompassDial score={score} active={wSum > 0} />
        <div>
          <h1>{data ? (wSum ? `This wallet ${lean}` : pending ? "Reading your holdings" : "No readable holdings") : "Read your wallet"}</h1>
          <p>
            {data
              ? `${short(data.address)} holds ${fmtUsd(total)} across ${holdings.length} token${holdings.length === 1 ? "" : "s"}. Each holding gets the same Buy, Sell or Neutral read as the Direction table, weighted by how much of the wallet it is.`
              : "Connect a Solana wallet or paste any address. Every holding gets a Buy, Sell or Neutral read, and the compass shows where the whole wallet points, weighted by value."}
          </p>
          {data && wSum > 0 && (
            <div className="tally num">
              <span className="up"><b>{pct(expo.bullish).toFixed(0)}%</b> in Buy reads</span>
              <span className="down"><b>{pct(expo.bearish).toFixed(0)}%</b> in Sell reads</span>
              <span className="muted"><b>{pct(expo.neutral).toFixed(0)}%</b> Neutral</span>
              {expo.unread > 0 && <span className="faint">{pct(expo.unread).toFixed(0)}% not read yet or no data</span>}
            </div>
          )}
        </div>
      </section>

      <div className="controls">
        <form className="search" style={{ display: "flex", gap: 8 }} onSubmit={(e) => { e.preventDefault(); load(input); }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Paste a Solana wallet address" aria-label="Solana wallet address" />
          <button className="btn btn-ink" type="submit" disabled={loading}>Read wallet</button>
        </form>
        {wallets.length > 0 ? (
          wallets.map((w) => <button key={w.name} className="btn" onClick={() => connect(w.provider)}>Connect {w.name}</button>)
        ) : (
          <a className="btn" href="https://phantom.app/download" target="_blank" rel="noreferrer">Get a Solana wallet</a>
        )}
      </div>
      <div className={`status ${loading || pending ? "loading" : ""}`}>
        {loading ? "Reading balances from Solana" : pending ? `Reading ${holdings.filter((h) => h.pool).length - pending} of ${holdings.filter((h) => h.pool).length} holdings` : "Read only. Talons Compass never asks you to sign or send anything."}
      </div>

      {error && <div className="banner" role="alert">{error}</div>}

      {data && wSum > 0 && (
        <div className="expo" aria-label="Wallet value by read">
          {(["bullish", "neutral", "bearish"] as Dir[]).map((d) => pct(expo[d]) > 0 && (
            <div key={d} className={`expo-${d}`} style={{ width: `${pct(expo[d])}%` }} title={`${CALL[d].label}: ${fmtUsd(expo[d])}`} />
          ))}
          {pct(expo.unread) > 0 && <div className="expo-unread" style={{ width: `${pct(expo.unread)}%` }} title={`Not read: ${fmtUsd(expo.unread)}`} />}
        </div>
      )}

      {data && holdings.length > 0 && (
        <div className="sheet">
          <table className="grid">
            <thead>
              <tr>
                <th>Token</th>
                <th>Holding</th>
                <th>Value</th>
                <th className="hide-sm">Share</th>
                {TFS.map((tf) => <th key={tf} className="hide-sm">{tf}</th>)}
                <th>Overall</th>
              </tr>
            </thead>
            <tbody>
              {holdings.map((h) => {
                const row = rows[h.mint];
                const go = () => { if (h.pool) router.push(`/token/${h.mint}`); };
                return (
                  <tr key={h.mint} className="row" tabIndex={h.pool ? 0 : -1} onClick={go} onKeyDown={(e) => { if (e.key === "Enter") go(); }}>
                    <td>
                      <div className="tok-cell">
                        {h.pool ? <StarButton mint={h.mint} pool={h.pool} symbol={h.symbol || short(h.mint)} name={h.name || ""} /> : <span className="star-gap" />}
                        <TokenLogo src={h.image} symbol={h.symbol || "?"} />
                        <div>
                          {h.pool
                            ? <Link href={`/token/${h.mint}`} className="tok tok-link" onClick={(e) => e.stopPropagation()}>{h.symbol || short(h.mint)}</Link>
                            : <div className="tok">{h.symbol || short(h.mint)}</div>}
                          <div className="tok-sub">{h.name || h.mint}</div>
                        </div>
                      </div>
                    </td>
                    <td>{fmtAmount(h.amount)}<div className="tok-sub" style={{ marginLeft: "auto" }}>at {fmtPrice(h.priceUsd)}</div></td>
                    <td>{fmtUsd(h.valueUsd)}</td>
                    <td className="muted hide-sm">{pct(h.valueUsd).toFixed(1)}%</td>
                    {h.pool
                      ? TFS.map((tf) => <td key={tf} className="hide-sm"><TfCell row={row} tf={tf} /></td>)
                      : <td colSpan={4} className="faint hide-sm">No Solana pool to read</td>}
                    <td>{h.pool ? <OverallCell row={row} /> : <span className="faint">-</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {data && holdings.length === 0 && (
        <div className="sheet empty">This wallet has no token worth $1 or more that CoinGecko can price. Try another address.</div>
      )}

      {data && (data.hidden.belowMin > 0 || data.hidden.unpriced > 0 || data.hidden.overLimit > 0 || (data.hidden.notPriced || 0) > 0) && (
        <p className="faint" style={{ fontSize: 13, marginTop: 10 }}>
          Not shown: {[
            data.hidden.belowMin > 0 && `${data.hidden.belowMin} worth under $1`,
            data.hidden.unpriced > 0 && `${data.hidden.unpriced} with no CoinGecko price (often spam airdrops)`,
            data.hidden.overLimit > 0 && `${data.hidden.overLimit} smaller holdings past the top 25`,
            (data.hidden.notPriced || 0) > 0 && `${data.hidden.notPriced} not priced in time (a very large wallet)`,
          ].filter(Boolean).join(", ")}.
        </p>
      )}

      <section className="note">
        <h2>How the wallet read works</h2>
        <p>
          Balances come straight from Solana: SOL, SPL tokens and Token-2022 tokens such as xStocks. CoinGecko&apos;s onchain API prices each token and gives its
          deepest pool, which is then read by every strategy exactly like the Direction table. The wallet score is the average of the holdings&apos; overall scores,
          weighted by their dollar value, so a large Sell holding moves the needle more than a small Buy one. Nothing is signed or sent from your wallet.
        </p>
      </section>
    </>
  );
}
