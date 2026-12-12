"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Token, WSOL, fmtUsd, fmtPrice, fmtPct, capOf } from "@/lib/format";
import { CompassDial } from "@/components/Compass";
import { PriceChart } from "@/components/PriceChart";
import { TokenSwap } from "@/components/TokenSwap";
import { Search } from "@/components/Search";
import { StarButton } from "@/components/StarButton";
import { TokenLogo } from "@/components/TokenLogo";
import { DirResult, CALL, TfTabs, Breakdown } from "@/components/Reads";
import { SafetyPanel } from "@/components/SafetyPanel";
import { TokenLinks } from "@/components/TokenLinks";
import { FuturesBox } from "@/components/FuturesBox";
import { InsiderBox } from "@/components/InsiderBox";
import { SupplyBox } from "@/components/SupplyBox";
import { InsightsPanel } from "@/components/InsightsPanel";
import { FlipBox, useFlip } from "@/components/FlipBox";
import { readSummary } from "@/lib/summary";

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

export default function TokenPage({ params }: { params: { mint: string } }) {
  const mint = decodeURIComponent(params.mint);
  const router = useRouter();
  const [token, setToken] = useState<Token | null>(null);
  const [metaState, setMetaState] = useState<"loading" | "ready" | "none" | "error">("loading");
  const [metaErr, setMetaErr] = useState("");
  const [read, setRead] = useState<DirResult | null>(null);
  const [readState, setReadState] = useState<"loading" | "ready" | "error">("loading");
  const [tf, setTf] = useState("4h");
  const [copied, setCopied] = useState(false);
  const flip = useFlip(token?.address, mint);
  const flipRow = flip.data?.timeframes.find((r) => r.tf === tf && r.ok) || null;

  useEffect(() => {
    if (!ADDR.test(mint)) { setMetaState("none"); return; }
    let alive = true;
    setMetaState("loading"); setToken(null); setRead(null); setReadState("loading");
    (async () => {
      try {
        // Live launches passes the pool it got from the launch stream: a brand-new token may not have its pools listed yet
        const known = new URLSearchParams(window.location.search).get("pool");
        const r = await fetch(`/api/universe?mint=${mint}${known && ADDR.test(known) ? `&pool=${known}` : ""}`);
        const d = await r.json();
        if (!alive) return;
        // CoinGecko answers 404 for an address with no token: that is "no pool", not a load failure
        if (r.status === 404) { setMetaState("none"); return; }
        if (!r.ok) { setMetaState("error"); setMetaErr(d.missingKey ? "The CoinGecko API key is missing on the server." : d.error || "request failed"); return; }
        const t: Token | undefined = d.tokens?.[0];
        if (!t) { setMetaState("none"); return; }
        const tok = { ...t, mint, symbol: mint === WSOL ? "SOL" : t.symbol };
        setToken(tok); setMetaState("ready");
        document.title = `${tok.symbol} | Talons Compass`;
        const rr = await fetch(`/api/direction?pool=${tok.address}&mint=${mint}`);
        const dd = await rr.json();
        if (!alive) return;
        if (rr.ok) { setRead(dd); setReadState("ready"); } else setReadState("error");
      } catch {
        if (alive) { setMetaState("error"); setMetaErr("couldn't reach the server"); }
      }
    })();
    return () => { alive = false; };
  }, [mint]);

  const copyMint = async () => {
    try { await navigator.clipboard.writeText(mint); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };

  const o = read?.overall;
  const call = o ? CALL[o.dir] : null;
  const summary = read && o ? readSummary(read.timeframes, o) : "";

  return (
    <>
      <div className="tok-top">
        <button className="btn" onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}>Back</button>
        <Search onPick={(t) => router.push(`/token/${t.mint || t.address}`)} />
      </div>

      {metaState === "loading" && <div className="sheet empty loading">Finding this token&apos;s Solana pool</div>}
      {metaState === "none" && (
        <div className="sheet empty">No Solana pool found for {ADDR.test(mint) ? short(mint) : "this address"}. Check the mint address or search for the token by name.</div>
      )}
      {metaState === "error" && <div className="banner" role="alert">Couldn&apos;t load this token: {metaErr}.</div>}

      {token && (
        <>
          <section className="tok-head">
            <div>
              <div className="tok-title-row">
                <TokenLogo src={token.image} symbol={token.symbol} size={40} />
                <h1 className="tok-title">{token.symbol}</h1>
                <StarButton mint={mint} pool={token.address} symbol={token.symbol} name={token.stockName || token.name} size="lg" />
              </div>
              <div className="muted">{token.stockName || token.name}</div>
              {readState === "ready" && o && o.tfAvailable > 0 && call && (
                <a href="#read" className={`call ${call.cls} tok-call`}>
                  {o.strong ? `Strong ${call.label.toLowerCase()}` : call.label} <span className="call-pct num">{o.score >= 0 ? "+" : ""}{o.score.toFixed(2)}</span>
                </a>
              )}
              {readState === "ready" && summary && <p className="tok-summary">{summary}</p>}
              {readState === "loading" && <div className="faint loading tok-call">Reading</div>}
            </div>
            <dl className="stats num">
              <div><dt>Price</dt><dd>{fmtPrice(token.priceUsd)}</dd></div>
              <div><dt>24h</dt><dd className={token.change24h >= 0 ? "up" : "down"}>{fmtPct(token.change24h)}</dd></div>
              <div><dt>Liquidity</dt><dd>{fmtUsd(token.liquidity)}</dd></div>
              {capOf(token) && (
                <div title={capOf(token)!.label === "FDV" ? "Fully diluted value: price times total supply. CoinGecko has no circulating supply for this token." : "Price times circulating supply, from CoinGecko"}>
                  <dt>{capOf(token)!.label}</dt><dd>{fmtUsd(capOf(token)!.value)}</dd>
                </div>
              )}
              <div><dt>24h volume</dt><dd>{fmtUsd(token.volume24h)}</dd></div>
              <div>
                <dt>Mint</dt>
                <dd><button className="linkish" onClick={copyMint} title="Copy mint address">{copied ? "Copied" : short(mint)}</button></dd>
              </div>
              <div><dt>Pool</dt><dd title={token.address}>{short(token.address)}{token.dex ? ` on ${token.dex}` : ""}</dd></div>
              <TokenLinks mint={mint} />
            </dl>
          </section>

          {token.risks && token.risks.length > 0 && (
            <div className="risk" role="alert">
              <b>High risk pool.</b> This pool shows signs seen on scam and wash-traded tokens:
              <ul>{token.risks.map((r) => <li key={r}>{r}.</li>)}</ul>
              Strategy reads on fake volume are not meaningful. It is left out of the Trending and Top volume lists.
            </div>
          )}

          <section className="tok-grid">
            <div>
              {readState === "ready" && read && <TfTabs data={read} tf={tf} onPick={setTf} />}
              <PriceChart pool={token.address} mint={mint} tf={tf} symbol={token.symbol} height={430} flip={flipRow} cap={capOf(token)} />
            </div>
            <aside>
              <TokenSwap mint={mint} symbol={token.symbol} />
            </aside>
          </section>

          {/* The read sits right under the chart it explains, before the flip prices that build on it */}
          <section className="tok-read" id="read">
            {readState === "loading" && <div className="muted loading">Running the strategies on every timeframe</div>}
            {readState === "error" && <div className="banner">Couldn&apos;t read this token right now. Reload the page to try again.</div>}
            {readState === "ready" && read && (
              <>
                <div className="hero" style={{ paddingTop: 8 }}>
                  <CompassDial score={o?.score ?? 0} active={!!o?.tfAvailable} />
                  <div>
                    {o && o.tfAvailable > 0 && call ? (
                      <>
                        <h2 className="read-h" style={{ color: call.color }}>{o.strong ? `Strong ${call.label.toLowerCase()}` : call.label}</h2>
                        <p>
                          {read.strategies} strategies read {token.symbol} on {o.tfAvailable} timeframe{o.tfAvailable === 1 ? "" : "s"}. The weighted score is{" "}
                          <b className="num">{o.score >= 0 ? "+" : ""}{o.score.toFixed(2)}</b> on a scale from −1 (every vote sell) to +1 (every vote buy)
                          {o.strong ? ", and at least three timeframes agree." : "."}
                        </p>
                      </>
                    ) : (
                      <>
                        <h2 className="read-h">Too new to read</h2>
                        <p>This pool doesn&apos;t have 60 candles on any timeframe yet. The read appears once there is enough history.</p>
                      </>
                    )}
                  </div>
                </div>
                <Breakdown data={read} tf={tf} />
              </>
            )}
          </section>

          <FlipBox symbol={token.symbol} flip={flip} />
          <SafetyPanel mint={mint} isStock={!!token.stockName} />
          {!token.stockName && <SupplyBox mint={mint} symbol={token.symbol} />}
          {!token.stockName && <InsiderBox mint={mint} symbol={token.symbol} />}
          {!token.stockName && <FuturesBox mint={mint} symbol={token.symbol} read={readState === "ready" && read?.overall?.tfAvailable ? read.overall.dir : null} />}
          <InsightsPanel mint={mint} symbol={token.symbol} />
          <div className="sm-link">
            <span>Who is making money on {token.symbol}, and are they still in?</span>
            <Link className="btn" href={`/smart?token=${mint}`}>Open smart money</Link>
          </div>
          {!token.stockName && (
            <div className="sm-link">
              <span>Thinking of buying {token.symbol}? Every check and what your trade does to the price, in one report.</span>
              <Link className="btn" href={`/check?q=${mint}`}>Check before buying</Link>
            </div>
          )}
          <div className="sm-link">
            <span>Share {token.symbol} as a 15 second video: the chart, the signals and the read, ready for X and TikTok.</span>
            <Link className="btn" href={`/video?q=${mint}&tf=${tf}`}>Make a video</Link>
          </div>
        </>
      )}
    </>
  );
}
