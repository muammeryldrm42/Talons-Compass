"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { W, H, drawFrame, loadFonts, webCodecsCodec, encodeMp4, recordRealtime, type VideoData, type VDir } from "@/lib/videoRender";

const TFS = ["15m", "1h", "4h", "1d"];
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const KEEP = 120;

type St = "idle" | "loading" | "rendering" | "ready" | "error";

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(null), 6000);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = src;
  });
}

// The read API says bullish and bearish; the video says Buy and Sell
const toDir = (d: unknown): VDir | null => (d === "bullish" || d === "buy" ? "buy" : d === "bearish" || d === "sell" ? "sell" : d === "neutral" ? "neutral" : null);

const safeName = (s: string) => s.replace(/[^A-Za-z0-9]/g, "").slice(0, 16) || "token";

function VideoInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState(sp.get("q") || "");
  const [tf, setTf] = useState(TFS.includes(sp.get("tf") || "") ? sp.get("tf")! : "4h");
  const [state, setState] = useState<St>("idle");
  const [msg, setMsg] = useState("");
  const [progress, setProgress] = useState(0);
  const [out, setOut] = useState<{ url: string; blob: Blob; ext: string; symbol: string; tf: string; page: string; mint: string; dir: VDir; score: number } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const busy = state === "loading" || state === "rendering";

  useEffect(() => () => { if (out) URL.revokeObjectURL(out.url); }, [out]);

  const make = async (query: string, frame: string) => {
    const t = query.trim();
    if (!t || busy) return;
    setState("loading"); setMsg(""); setProgress(0);
    if (out) { URL.revokeObjectURL(out.url); setOut(null); }
    router.replace(`/video?q=${encodeURIComponent(t)}&tf=${frame}`, { scroll: false });
    try {
      const r = await fetch(`/api/badge?q=${encodeURIComponent(ADDR.test(t) ? t : `$${t.replace(/^\$/, "").toUpperCase()}`)}`);
      const b = await r.json();
      if (!r.ok) throw new Error(b.error || "request failed");
      if (!b.found) {
        setMsg(b.reason === "stablecoin" ? "That's a stablecoin; its chart is flat, so there's no video to make." : `No Solana token found for "${t.replace(/^\$/, "")}". Paste the contract address, or a symbol CoinGecko lists on Solana.`);
        setState("error"); return;
      }
      if (!b.read) { setMsg(`${b.symbol} doesn't have enough price history for a read yet, so there's no video to make.`); setState("error"); return; }
      const qs = `pool=${b.pool}&mint=${b.mint}&tf=${frame}`;
      const [c, s, logo, fl] = await Promise.all([
        fetch(`/api/candles?${qs}`).then((x) => x.json()),
        fetch(`/api/signals?${qs}`).then((x) => x.json()).catch(() => ({ markers: [] })),
        b.image ? loadImage(`/api/logo?u=${encodeURIComponent(b.image)}`) : Promise.resolve(null),
        fetch(`/api/flip?pool=${b.pool}&mint=${b.mint}`).then((x) => (x.ok ? x.json() : null)).catch(() => null),
        loadFonts(),
      ]);
      const candles = (c.candles || []).slice(-KEEP);
      if (candles.length < 30) { setMsg(`The ${frame} chart of ${b.symbol} has only ${candles.length} candles. Pick a shorter timeframe or another token.`); setState("error"); return; }
      const first = candles[0].time;
      const data: VideoData = {
        symbol: b.symbol, name: b.name, price: b.price, change24h: b.change24h ?? 0, logo, tf: frame, candles,
        markers: (s.markers || []).filter((m: any) => m.time >= first).map((m: any) => ({ time: m.time, side: m.side })),
        read: {
          dir: toDir(b.read.dir) || "neutral", strong: !!b.read.strong, score: b.read.score,
          tf: Object.fromEntries(Object.entries(b.read.tf || {}).map(([k, v]) => [k, toDir(v)])),
        },
        summary: b.summary || "", risks: b.risks || [], site: window.location.host,
        flips: fl?.overall?.ok
          ? ([["Above", fl.overall.up], ["Below", fl.overall.down], ["Above", fl.overall.buy], ["Below", fl.overall.sell]] as const)
              .filter(([, f]) => f)
              .map(([side, f]: any) => ({ side, price: f.price, pct: f.pct, to: toDir(f.to) || "neutral" }))
              .filter((f, i, all) => all.findIndex((g) => Math.abs(g.price - f.price) / f.price < 0.001) === i)
          : [],
      };
      const cv = canvas.current!;
      drawFrame(cv.getContext("2d")!, 0, data);
      setState("rendering");
      const codec = await webCodecsCodec();
      const res = codec
        ? { blob: await encodeMp4(cv, data, codec, setProgress), ext: "mp4" }
        : await recordRealtime(cv, data, setProgress);
      setOut({ url: URL.createObjectURL(res.blob), blob: res.blob, ext: res.ext, symbol: b.symbol, tf: frame, page: b.url, mint: b.mint, dir: data.read.dir, score: b.read.score });
      setState("ready");
      document.title = `${b.symbol} video | Talons Compass`;
    } catch (e: any) {
      setMsg(e?.message ? `Couldn't make the video: ${e.message}` : "Couldn't make the video. Try again in a minute.");
      setState("error");
    }
  };

  useEffect(() => {
    document.title = "Token video | Talons Compass";
    if (sp.get("q")) make(sp.get("q")!, tf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const file = out ? `${safeName(out.symbol)} ${out.tf} Talons Compass.${out.ext}` : "";
  const word = out ? (out.dir === "buy" ? "Buy" : out.dir === "sell" ? "Sell" : "Neutral") : "";
  const post = out ? `$${out.symbol} on Talons Compass: ${word}, score ${out.score >= 0 ? "+" : ""}${out.score.toFixed(2)}. Data by CoinGecko API.\n${out.page}` : "";
  const canShare = !!out && typeof navigator !== "undefined" && !!navigator.canShare && navigator.canShare({ files: [new File([out.blob], file, { type: out.blob.type })] });

  const share = async () => {
    if (!out) return;
    try { await navigator.share({ files: [new File([out.blob], file, { type: out.blob.type })], text: post }); } catch { /* closed */ }
  };

  return (
    <>
      <section className="tr-head">
        <h1>Turn any Solana token into a 15 second video</h1>
        <p>
          The chart plays, every Compass signal lands on the candle it came from, and the read closes the clip. Vertical 1080 by 1920, ready for X,
          TikTok and Reels. It&apos;s made in your browser from live data, and nothing is uploaded.
        </p>
        <form className="ck-form" onSubmit={(e) => { e.preventDefault(); make(q, tf); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Contract address or symbol, like WIF" aria-label="Token contract address or symbol" autoFocus={!sp.get("q")} spellCheck={false} />
          <div className="ck-size" role="group" aria-label="Chart timeframe">
            {TFS.map((x) => <button type="button" key={x} className={tf === x ? "on" : ""} aria-pressed={tf === x} onClick={() => setTf(x)} disabled={busy}>{x}</button>)}
          </div>
          <button className="btn btn-ink" type="submit" disabled={busy}>{busy ? "Making" : "Make video"}</button>
        </form>
      </section>

      {state === "error" && <div className="banner" role="alert">{msg}</div>}

      <section className="vd-stage">
        <div className="vd-frame">
          {out && state === "ready" ? (
            <video className="vd-video" src={out.url} controls playsInline loop autoPlay muted />
          ) : (
            <canvas ref={canvas} width={W} height={H} className={`vd-canvas${busy ? "" : " vd-idle"}`} />
          )}
          {!busy && !out && <div className="vd-empty">Your video shows up here</div>}
        </div>

        <div className="vd-side">
          {state === "loading" && <p className="status loading">Getting the chart, the signals and the read</p>}
          {state === "rendering" && (
            <div className="vd-progress" role="status">
              <span>Drawing and encoding the frames</span>
              <div className="vd-bar"><i style={{ width: `${Math.round(progress * 100)}%` }} /></div>
              <b className="num">{Math.round(progress * 100)}%</b>
            </div>
          )}
          {state === "ready" && out && (
            <div className="vd-done">
              <h2>{out.symbol} on the {out.tf} chart</h2>
              <p className="muted">{(out.blob.size / 1e6).toFixed(1)} MB, {out.ext === "mp4" ? "MP4" : "WebM"}, 15 seconds, no sound.</p>
              {out.ext !== "mp4" && <p className="banner">This browser could only make a WebM file, which X doesn&apos;t accept. Chrome, Edge and Safari make MP4.</p>}
              <div className="vd-actions">
                <a className="btn btn-ink" href={out.url} download={file}>Download video</a>
                {canShare && <button className="btn" onClick={share}>Share</button>}
                <a className="btn" href={`https://x.com/intent/post?text=${encodeURIComponent(post)}`} target="_blank" rel="noreferrer">Write the X post</a>
              </div>
              <p className="faint vd-note">X opens with the text ready; attach the downloaded video to the post. On a phone, Share sends the video straight to TikTok, X or Instagram.</p>
              <Link className="vd-link" href={`/token/${out.mint}`}>Open the {out.symbol} page</Link>
            </div>
          )}
          {(state === "idle" || state === "error") && (
            <ul className="vd-steps">
              <li><b>Opening:</b> the token, its price and its 24 hour change</li>
              <li><b>Chart:</b> the last 120 candles play, and each Buy or Sell signal lands where the read changed side</li>
              <li><b>Timeframes:</b> the read on 15m, 1h, 4h and 1d</li>
              <li><b>Closing card:</b> the overall read, its score, its flip prices and the summary in plain words</li>
            </ul>
          )}
          <p className="faint vd-note">Every number comes from the CoinGecko API at the moment you make the video. Not financial advice.</p>
        </div>
      </section>
    </>
  );
}

export default function VideoPage() {
  return <Suspense fallback={<div className="status loading">Loading</div>}><VideoInner /></Suspense>;
}
