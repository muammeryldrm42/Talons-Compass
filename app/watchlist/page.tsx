"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Dir } from "@/lib/direction";
import { Token, fmtUsd, fmtPct } from "@/lib/format";
import { CapValue } from "@/components/CapValue";
import { CompassDial } from "@/components/Compass";
import { StarButton } from "@/components/StarButton";
import { TokenLogo } from "@/components/TokenLogo";
import { RowState, hasRead, TfCell, OverallCell } from "@/components/Reads";
import { WatchItem, getWatchlist, onWatchlistChange } from "@/lib/watchlist";

const TFS = ["15m", "1h", "4h", "1d"] as const;
const CONCURRENCY = 4;

export default function WatchlistPage() {
  const router = useRouter();
  const [items, setItems] = useState<WatchItem[] | null>(null);
  const [tokens, setTokens] = useState<Record<string, Token | null>>({});
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const runId = useRef(0);
  const fetched = useRef<Set<string>>(new Set());

  // Fresh price and pool for each watched token, then its read
  const load = useCallback(async (list: WatchItem[]) => {
    const id = ++runId.current;
    // Only tokens not read yet; starring one more does not reload the rest
    const todo = list.filter((w) => !fetched.current.has(w.mint));
    todo.forEach((w) => fetched.current.add(w.mint));
    let i = 0;
    const worker = async () => {
      while (i < todo.length && id === runId.current) {
        const w = todo[i++];
        setRows((r) => ({ ...r, [w.mint]: { status: "loading" } }));
        try {
          const mr = await fetch(`/api/universe?mint=${w.mint}`);
          const md = await mr.json();
          const t: Token | undefined = md.tokens?.[0];
          if (!mr.ok || !t) {
            setTokens((x) => ({ ...x, [w.mint]: null }));
            setRows((r) => ({ ...r, [w.mint]: { status: "error", error: mr.ok ? "No Solana pool found" : md.error || "Request failed" } }));
            continue;
          }
          const tok = { ...t, mint: w.mint, symbol: w.symbol || t.symbol };
          setTokens((x) => ({ ...x, [w.mint]: tok }));
          const dr = await fetch(`/api/direction?pool=${tok.address}&mint=${w.mint}`);
          const dd = await dr.json();
          setRows((r) => ({ ...r, [w.mint]: dr.ok ? { status: "done", data: dd } : { status: "error", error: dd.error || "Request failed" } }));
        } catch {
          setRows((r) => ({ ...r, [w.mint]: { status: "error", error: "Network error" } }));
        }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const sync = () => {
      const list = getWatchlist();
      setItems(list);
      load(list);
    };
    sync();
    return onWatchlistChange(sync);
  }, [load]);

  const list = items || [];
  const withRead = list.filter((w) => hasRead(rows[w.mint]));
  const counts: Record<Dir, number> = { bullish: 0, bearish: 0, neutral: 0 };
  withRead.forEach((w) => { counts[rows[w.mint]!.data!.overall.dir]++; });
  const avg = withRead.length ? withRead.reduce((a, w) => a + rows[w.mint]!.data!.overall.score, 0) / withRead.length : 0;
  const pending = list.filter((w) => !rows[w.mint] || rows[w.mint].status === "loading" || rows[w.mint].status === "queued").length;
  // "Split" only when Buy and Sell reads pull against each other; otherwise the middle is a Neutral read
  const lean = avg >= 0.15 ? "leans Buy" : avg <= -0.15 ? "leans Sell" : counts.bullish && counts.bearish ? "is split" : "reads Neutral";

  return (
    <>
      <section className="hero">
        <CompassDial score={avg} active={withRead.length > 0} />
        <div>
          <h1>{list.length === 0 ? "Your watchlist" : withRead.length ? `Your watchlist ${lean}` : "Reading your watchlist"}</h1>
          <p>
            Tokens you star show up here with their latest read on every timeframe. The list is saved in this browser only:
            no account, and nothing is sent anywhere.
          </p>
          {withRead.length > 0 && (
            <div className="tally num">
              <span className="up"><b>{counts.bullish}</b> Buy</span>
              <span className="down"><b>{counts.bearish}</b> Sell</span>
              <span className="muted"><b>{counts.neutral}</b> Neutral</span>
              <span className="faint">{withRead.length} of {list.length} read{pending ? `, ${pending} to go` : ""}</span>
            </div>
          )}
        </div>
      </section>

      {items !== null && list.length === 0 && (
        <div className="sheet empty">
          Nothing here yet. Tap the ☆ next to any token in <Link href="/" className="tok-link" style={{ fontWeight: 600 }}>Direction</Link>, your wallet or a token page to follow it here.
        </div>
      )}

      {list.length > 0 && (
        <div className="sheet">
          <table className="grid">
            <thead>
              <tr>
                <th>Token</th>
                <th className="hide-sm">Market cap</th>
                <th>24h</th>
                <th className="hide-sm">Liquidity</th>
                {TFS.map((tf) => <th key={tf} className="hide-sm">{tf}</th>)}
                <th>Overall</th>
              </tr>
            </thead>
            <tbody>
              {list.map((w) => {
                const t = tokens[w.mint];
                const row = rows[w.mint];
                const go = () => router.push(`/token/${w.mint}`);
                return (
                  <tr key={w.mint} className="row" tabIndex={0} onClick={go} onKeyDown={(e) => { if (e.key === "Enter") go(); }}>
                    <td>
                      <div className="tok-cell">
                        <StarButton mint={w.mint} pool={w.pool} symbol={w.symbol} name={w.name} />
                        <TokenLogo src={t?.image} symbol={w.symbol} />
                        <div>
                          <Link href={`/token/${w.mint}`} className="tok tok-link" onClick={(e) => e.stopPropagation()}>{w.symbol}</Link>
                          <div className="tok-sub">{w.name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="hide-sm">{t ? <CapValue t={t} /> : <span className="faint">-</span>}</td>
                    <td className={t ? (t.change24h >= 0 ? "up" : "down") : ""}>{t ? fmtPct(t.change24h) : <span className="faint">-</span>}</td>
                    <td className="muted hide-sm">{t ? fmtUsd(t.liquidity) : "-"}</td>
                    {TFS.map((tf) => <td key={tf} className="hide-sm"><TfCell row={row} tf={tf} /></td>)}
                    <td><OverallCell row={row} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
