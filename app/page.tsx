"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Dir } from "@/lib/direction";
import { Token, fmtUsd, fmtPrice, fmtPct } from "@/lib/format";
import { CapValue } from "@/components/CapValue";
import { Search } from "@/components/Search";
import { StarButton } from "@/components/StarButton";
import { TokenLogo } from "@/components/TokenLogo";
import { CompassDial } from "@/components/Compass";
import { RowState, Filter, hasRead, TfCell, OverallCell } from "@/components/Reads";

type Universe = "trending" | "top" | "gainers" | "losers" | "stocks" | "stockmemes";
const TFS = ["15m", "1h", "4h", "1d"] as const;

const UNIVERSES: { key: Universe; label: string; noun: string; hint: string }[] = [
  { key: "trending", label: "Trending", noun: "Trending Solana tokens", hint: "Solana pools trending over the last 24 hours. Pools with fake volume or almost no liquidity are left out." },
  { key: "top", label: "Top volume", noun: "The most traded Solana tokens", hint: "The most traded Solana tokens listed on CoinGecko. Stablecoins and pools with fake volume or almost no liquidity are left out." },
  { key: "gainers", label: "Gainers", noun: "Today's biggest Solana gainers", hint: "The Solana coins up the most in 24 hours (CoinGecko top gainers and the Solana ecosystem category). Is the move still going? Each read says what the strategies see now." },
  { key: "losers", label: "Losers", noun: "Today's biggest Solana losers", hint: "The Solana coins down the most in 24 hours (CoinGecko top losers and the Solana ecosystem category). Is the drop still going? Each read says what the strategies see now." },
  { key: "stocks", label: "Stocks", noun: "Tokenized stocks on Solana", hint: "Tokenized stocks (xStocks) trading in Solana pools." },
  { key: "stockmemes", label: "Stock memes", noun: "Trending stock meme tokens", hint: "Trending Solana tokens whose pool is paired with a tokenized stock (like SI / NVDAx) instead of SOL or USDC. Pools with fake volume or almost no liquidity are left out; small pools stay, so check the liquidity before trading." },
];

const CONCURRENCY = 4;

export default function DirectionPage() {
  const [universe, setUniverse] = useState<Universe>("trending");
  const [tokens, setTokens] = useState<Token[]>([]);
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [loadingList, setLoadingList] = useState(true); // true until the first list arrives, so the empty message never flashes
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sortByConviction, setSortByConviction] = useState(true);
  const router = useRouter();
  const runId = useRef(0);

  const scanTokens = useCallback(async (list: Token[], id: number) => {
    let i = 0;
    const worker = async () => {
      while (i < list.length && id === runId.current) {
        const t = list[i++];
        setRows((r) => ({ ...r, [t.address]: { status: "loading" } }));
        try {
          const res = await fetch(`/api/direction?pool=${t.address}&mint=${t.mint}`);
          const d = await res.json();
          if (id !== runId.current) return;
          if (!res.ok) {
            if (d.missingKey) setError("The CoinGecko API key is missing. Add COINGECKO_API_KEY to the server environment and redeploy.");
            setRows((r) => ({ ...r, [t.address]: { status: "error", error: d.error || "Request failed" } }));
          } else {
            setRows((r) => ({ ...r, [t.address]: { status: "done", data: d } }));
          }
        } catch {
          if (id === runId.current) setRows((r) => ({ ...r, [t.address]: { status: "error", error: "Network error" } }));
        }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  }, []);

  const loadUniverse = useCallback(async (u: Universe) => {
    const id = ++runId.current;
    setUniverse(u); setLoadingList(true); setError(""); setTokens([]); setRows({}); setFilter("all");
    try {
      const r = await fetch(`/api/universe?list=${u}&limit=20`);
      const d = await r.json();
      if (id !== runId.current) return;
      if (!r.ok) {
        setError(d.missingKey ? "The CoinGecko API key is missing. Add COINGECKO_API_KEY to the server environment and redeploy." : `Couldn't load this list: ${d.error || "request failed"}.`);
        setLoadingList(false);
        return;
      }
      const list: Token[] = d.tokens || [];
      setTokens(list);
      setRows(Object.fromEntries(list.map((t) => [t.address, { status: "queued" } as RowState])));
      setLoadingList(false);
      // One cached request for the whole list; anything it misses is read one by one
      setRows(Object.fromEntries(list.map((t) => [t.address, { status: "loading" } as RowState])));
      let missing = list;
      try {
        const sr = await fetch(`/api/scan?list=${u}&limit=20`);
        if (id !== runId.current) return;
        if (sr.ok) {
          const sd = await sr.json();
          if (id !== runId.current) return;
          const got: Record<string, RowState> = {};
          for (const t of list) {
            const r = sd.reads?.[t.address];
            if (r && !r.error && r.overall) got[t.address] = { status: "done", data: r };
          }
          setRows((prev) => ({ ...prev, ...got }));
          missing = list.filter((t) => !got[t.address]);
        }
      } catch { /* fall back to one by one */ }
      if (missing.length && id === runId.current) scanTokens(missing, id);
    } catch {
      if (id === runId.current) { setError("Couldn't reach the server. Check your connection and reload."); setLoadingList(false); }
    }
  }, [scanTokens]);

  useEffect(() => { loadUniverse("trending"); }, [loadUniverse]);

  const openToken = (t: Token) => router.push(`/token/${t.mint || t.address}`);

  // Aggregates for the hero compass
  const read = tokens.map((t) => ({ t, row: rows[t.address] }));
  const withRead = read.filter((x) => hasRead(x.row));
  const counts: Record<Dir, number> = { bullish: 0, bearish: 0, neutral: 0 };
  withRead.forEach((x) => { counts[x.row!.data!.overall.dir]++; });
  const avg = withRead.length ? withRead.reduce((a, x) => a + x.row!.data!.overall.score, 0) / withRead.length : 0;
  const pending = read.filter((x) => x.row && (x.row.status === "queued" || x.row.status === "loading")).length;
  const strategyCount = read.find((x) => x.row?.status === "done")?.row?.data?.strategies;
  const meta = UNIVERSES.find((u) => u.key === universe)!;
  const lean = avg >= 0.15 ? "lean Buy" : avg <= -0.15 ? "lean Sell" : "are split";

  let view = read;
  if (filter !== "all") view = view.filter((x) => hasRead(x.row) && x.row!.data!.overall.dir === filter);
  if (sortByConviction) {
    const key = (x: typeof read[number]) => (hasRead(x.row) ? Math.abs(x.row!.data!.overall.score) : -1);
    view = [...view].sort((a, b) => key(b) - key(a));
  }

  // Stocks and the most traded tokens read better by price; launches and movers by market cap
  const showPrice = universe === "stocks" || universe === "top";
  return (
    <>
      <section className="hero">
        <CompassDial score={avg} active={withRead.length > 0} />
        <div>
          <h1>{withRead.length ? `${meta.noun} ${lean}` : loadingList || pending ? "Reading the market" : meta.noun}</h1>
          <p>
            Each token is checked by {strategyCount || "270+"} trading strategies on 15 minute, 1 hour, 4 hour and daily candles.
            Their votes become one Buy, Sell or Neutral read per token.
          </p>
          {withRead.length > 0 && (
            <div className="tally num">
              <span className="up"><b>{counts.bullish}</b> Buy</span>
              <span className="down"><b>{counts.bearish}</b> Sell</span>
              <span className="muted"><b>{counts.neutral}</b> Neutral</span>
              <span className="faint">{withRead.length} of {tokens.length} tokens read{pending ? `, ${pending} to go` : ""}</span>
            </div>
          )}
        </div>
      </section>

      {error && <div className="banner" role="alert">{error}</div>}

      <div className="controls">
        <div className="seg" role="tablist" aria-label="Token list">
          {UNIVERSES.map((u) => (
            <button key={u.key} role="tab" aria-selected={universe === u.key} className={universe === u.key ? "on" : ""} onClick={() => loadUniverse(u.key)}>
              {u.label}
            </button>
          ))}
        </div>
        <Search onPick={openToken} />
      </div>
      <div className={`status ${loadingList || pending ? "loading" : ""}`}>
        {loadingList ? "Loading the list" : pending ? `Reading ${tokens.length - pending} of ${tokens.length} tokens` : meta.hint}
      </div>

      {tokens.length > 0 && (
        <div className="filters">
          <button className={`pill ${filter === "all" ? "pill-on" : ""}`} onClick={() => setFilter("all")}>All {tokens.length}</button>
          <button className={`pill ${filter === "bullish" ? "pill-on" : ""}`} onClick={() => setFilter("bullish")}>Buy {counts.bullish}</button>
          <button className={`pill ${filter === "bearish" ? "pill-on" : ""}`} onClick={() => setFilter("bearish")}>Sell {counts.bearish}</button>
          <button className={`pill ${filter === "neutral" ? "pill-on" : ""}`} onClick={() => setFilter("neutral")}>Neutral {counts.neutral}</button>
          <label className="sortbox">
            <input type="checkbox" checked={sortByConviction} onChange={(e) => setSortByConviction(e.target.checked)} /> Strongest reads first
          </label>
        </div>
      )}

      {tokens.length > 0 ? (
        <div className="sheet">
          <table className="grid">
            <thead>
              <tr>
                <th>Token</th>
                <th className="hide-sm">{showPrice ? "Price" : "Market cap"}</th>
                <th>24h</th>
                <th className="hide-sm">Liquidity</th>
                {TFS.map((tf) => <th key={tf} className="hide-sm">{tf}</th>)}
                <th>Overall</th>
              </tr>
            </thead>
            <tbody>
              {view.map(({ t, row }) => (
                <tr key={t.address} className="row" tabIndex={0} onClick={() => openToken(t)}
                  onKeyDown={(e) => { if (e.key === "Enter") openToken(t); }}>
                  <td>
                    <div className="tok-cell">
                      <StarButton mint={t.mint} pool={t.address} symbol={t.symbol} name={t.stockName || t.name} />
                      <TokenLogo src={t.image} symbol={t.symbol} />
                      <div>
                        <Link href={`/token/${t.mint || t.address}`} className="tok tok-link" onClick={(e) => e.stopPropagation()}>{t.symbol}</Link>
                        <div className="tok-sub">{t.stockName || t.name}</div>
                      </div>
                    </div>
                  </td>
                  <td className="hide-sm">{showPrice ? fmtPrice(t.priceUsd) : <CapValue t={t} />}</td>
                  <td className={t.change24h >= 0 ? "up" : "down"}>{fmtPct(t.change24h)}</td>
                  <td className="muted hide-sm">{fmtUsd(t.liquidity)}</td>
                  {TFS.map((tf) => <td key={tf} className="hide-sm"><TfCell row={row} tf={tf} /></td>)}
                  <td><OverallCell row={row} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {view.length === 0 && <div className="empty">No token has this read yet. Pick another filter or wait for the scan to finish.</div>}
        </div>
      ) : (
        !loadingList && !error && (
          <div className="sheet empty">
            {universe === "stocks" ? "No tokenized stock pools on Solana right now. Try Trending, or add a token by name." : universe === "stockmemes" ? "No token paired with a tokenized stock is trending without risk flags right now. Try Trending, or add a token by name." : "This list is empty right now. Try another list or add a token by name."}
          </div>
        )
      )}

      <section className="note">
        <h2>How the read works</h2>
        <p>
          We take each token&apos;s deepest Solana pool and pull 300 candles per timeframe from the CoinGecko API. Every strategy in the library
          (trend, momentum, mean reversion, smart money concepts, candle patterns, volume and more) votes buy, sell or abstains.
          A timeframe&apos;s score is (buy − sell) ÷ (buy + sell): +0.15 or higher reads Buy, −0.15 or lower reads Sell, anything between reads Neutral.
          The overall read weights the daily 35%, 4 hour 30%, 1 hour 20% and 15 minute 15%, and is marked strong when at least three timeframes agree.
          Timeframes with fewer than 60 candles are left out and shown as no data. This is a market read, not financial advice.
        </p>
      </section>
    </>
  );
}

