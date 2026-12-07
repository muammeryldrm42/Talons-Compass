"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { TokenLogo } from "@/components/TokenLogo";
import { STATUS_LABEL, amt, usd, summary } from "@/lib/insiderText";

interface Item { id: string; symbol: string; name: string; image: string | null; mint: string; marketCap: number | null; price: number | null; wallets: number; insiderPct: number }
interface Move { at: string; from: string; to: string; amount: number; pctSupply: number; usd: number | null; to_kind: "insider" | "exchange" | "other"; toLabel: string | null; tx: string }
interface W { address: string; label: string; balance: number; pctSupply: number; out30: number; in30: number; lastMove: string | null }
interface Detail {
  found: boolean; supply: { total: number; insiderPct: number }; wallets: W[]; walletsTotal: number; checkedWallets: number; failedWallets: number;
  moves: Move[]; leftPct: number; leftUsd: number | null; toExchangePct: number; internalMoves: number; lastMove: string | null; quietDays: number | null; status: "quiet" | "watch" | "alert"; days: number;
}
type DS = Detail | "loading" | "none";
const short = (a: string) => `${a.slice(0, 4)}...${a.slice(-4)}`;
const when = (iso: string) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "-");
const ORDER = { alert: 0, watch: 1, quiet: 2 } as const;

export default function InsidersPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [checked, setChecked] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [det, setDet] = useState<Record<string, DS>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [only, setOnly] = useState<"all" | "moving">("all");

  useEffect(() => {
    document.title = "Insider wallets | Talons Compass";
    fetch("/api/insiders").then(async (r) => {
      const x = await r.json();
      if (!r.ok) { setError(x.error || "request failed"); setState("error"); return; }
      const list: Item[] = x.tokens || [];
      setItems(list); setChecked(x.checked || 0); setState("ready");
      let i = 0;
      const worker = async () => {
        while (i < list.length) {
          const t = list[i++];
          setDet((m) => ({ ...m, [t.id]: "loading" }));
          try {
            const d = await (await fetch(`/api/insiders?id=${t.id}`)).json();
            setDet((m) => ({ ...m, [t.id]: d?.found ? d : "none" }));
          } catch { setDet((m) => ({ ...m, [t.id]: "none" })); }
        }
      };
      Promise.all(Array.from({ length: 3 }, worker));
    }).catch(() => { setError("Couldn't reach the server. Check your connection and reload."); setState("error"); });
  }, []);

  const done = items.filter((t) => typeof det[t.id] === "object") as Item[];
  const moving = done.filter((t) => (det[t.id] as Detail).status !== "quiet").length;
  const alerts = done.filter((t) => (det[t.id] as Detail).status === "alert").length;
  const shown = useMemo(() => {
    const l = items.filter((t) => only === "all" || (typeof det[t.id] === "object" && (det[t.id] as Detail).status !== "quiet"));
    return l.sort((a, b) => {
      const da = det[a.id], db = det[b.id];
      const oa = typeof da === "object" ? ORDER[da.status] : 3, ob = typeof db === "object" ? ORDER[db.status] : 3;
      return oa - ob || (b.marketCap ?? 0) - (a.marketCap ?? 0);
    });
  }, [items, det, only]);
  const allDone = items.length > 0 && done.length + items.filter((t) => det[t.id] === "none").length === items.length;

  return (
    <>
      <section className="tr-head">
        <h1>{state !== "ready" ? "What insider wallets are doing with their tokens" : !items.length ? "No Solana token has insider wallets on CoinGecko yet" : allDone ? (alerts ? `Insider wallets of ${alerts} Solana ${alerts === 1 ? "token" : "tokens"} sent supply out in the last 30 days` : `Insider wallets of ${items.length} Solana tokens kept their supply this month`) : `Watching the insider wallets of ${items.length} Solana tokens`}</h1>
        <p>
          Team, treasury, investor and vesting wallets hold the supply that isn&apos;t circulating yet. When they move it, it can be about to hit the market.
          CoinGecko lists these wallets for each coin; Compass checks what the largest of them did with the token over the last 30 days.
        </p>
      </section>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      {state === "loading" && <div className="status loading">Finding insider wallets</div>}
      {state === "ready" && !items.length && <div className="sheet empty">Out of the {checked} largest Solana-native tokens, CoinGecko lists no non-circulating wallets on Solana for any. Check back later.</div>}

      {state === "ready" && items.length > 0 && (
        <>
          <div className="fr-bar">
            <div className="fr-tabs" role="tablist" aria-label="Show">
              <button role="tab" aria-selected={only === "all"} className={`fr-tab ${only === "all" ? "on" : ""}`} onClick={() => setOnly("all")}>All <b>{items.length}</b></button>
              <button role="tab" aria-selected={only === "moving"} className={`fr-tab fr-danger ${only === "moving" ? "on" : ""}`} onClick={() => setOnly("moving")}>Moving <b>{moving}</b></button>
            </div>
          </div>

          <ul className="in-list">
            {shown.map((t) => {
              const d = det[t.id];
              const isOpen = open === t.id;
              return (
                <li key={t.id} className={`in-card ${typeof d === "object" ? `in-${d.status}` : ""}`}>
                  <button className="in-head" onClick={() => setOpen(isOpen ? null : t.id)} aria-expanded={isOpen} disabled={typeof d !== "object"}>
                    <TokenLogo src={t.image} symbol={t.symbol} size={30} />
                    <span className="in-id"><b>{t.symbol}</b><span className="faint">{t.insiderPct.toFixed(1)}% of supply in {t.wallets} insider {t.wallets === 1 ? "wallet" : "wallets"}</span></span>
                    {typeof d === "object" ? <span className={`in-status in-s-${d.status}`}>{STATUS_LABEL[d.status]}</span> : d === "none" ? <span className="faint">No data</span> : <span className="faint loading">Checking</span>}
                  </button>
                  {typeof d === "object" && <p className="in-sum">{summary(d, t.symbol)}</p>}
                  {typeof d === "object" && isOpen && (
                    <div className="in-detail">
                      <table className="grid in-table">
                        <caption className="sr-only">{t.symbol} insider wallets</caption>
                        <thead><tr><th>Wallet</th><th>Holds</th><th className="hide-sm">Sent out, 30d</th><th className="hide-sm">Last move</th></tr></thead>
                        <tbody>
                          {d.wallets.map((w) => (
                            <tr key={w.address}>
                              <td><b>{w.label}</b><div className="tok-sub"><a href={`https://solscan.io/account/${w.address}`} target="_blank" rel="noopener noreferrer">{short(w.address)}</a></div></td>
                              <td className="num">{w.pctSupply.toFixed(2)}%<div className="tok-sub">{amt(w.balance)} {t.symbol}</div></td>
                              <td className="num hide-sm">{w.out30 ? `${amt(w.out30)} ${t.symbol}` : "-"}</td>
                              <td className="hide-sm faint">{w.lastMove ? when(w.lastMove) : "no move in 30 days"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {d.moves.length > 0 && (
                        <>
                          <b className="in-sub">Moves out, newest first</b>
                          <ul className="in-moves">
                            {d.moves.slice(0, 8).map((m, i) => (
                              <li key={m.tx + i} className={`in-m-${m.to_kind}`}>
                                <span className="faint">{when(m.at)}</span>
                                <span><b>{amt(m.amount)} {t.symbol}</b> ({m.pctSupply.toFixed(3)}% of supply{m.usd ? `, ${usd(m.usd)}` : ""}) to {m.to_kind === "other" ? <a href={`https://solscan.io/account/${m.to}`} target="_blank" rel="noopener noreferrer">{short(m.to)}</a> : <b>{m.toLabel}</b>}</span>
                                {m.tx && <a className="faint" href={`https://solscan.io/tx/${m.tx}`} target="_blank" rel="noopener noreferrer">tx</a>}
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                      {d.walletsTotal > d.checkedWallets && <p className="faint in-note">The {d.checkedWallets} largest of {d.walletsTotal} insider wallets are checked.</p>}
                      <Link className="btn" href={`/token/${t.mint}`}>Open {t.symbol} in Compass</Link>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="faint fr-foot">
            Insider wallets are the non-circulating wallets CoinGecko lists for each coin, kept to Solana addresses. Moves come from onchain transfers of the
            last 30 days. A move counts as leaving when it goes to a wallet outside that list; it counts as an exchange when the receiver is labelled as an
            exchange among the token&apos;s 40 largest holders, so some exchange deposits look like &ldquo;other&rdquo;. Supply leaving means 1% of total
            supply or more left in 30 days, or any amount went to an exchange. Out of the {checked} largest Solana-native tokens, {items.length} {items.length === 1 ? "has" : "have"} insider
            wallets listed. Data by CoinGecko API. Not financial advice.
          </p>
        </>
      )}
    </>
  );
}
