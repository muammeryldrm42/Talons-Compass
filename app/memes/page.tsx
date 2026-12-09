"use client";
import { useEffect, useState } from "react";
import type { Meme } from "@/lib/memes";
import { SIZE, drawMeme, loadMemeFonts } from "@/lib/memeRender";

type St = "loading" | "ready" | "error";

function render(m: Meme, variant: number, host: string): Promise<{ url: string; blob: Blob }> {
  const cv = document.createElement("canvas");
  cv.width = SIZE; cv.height = SIZE;
  drawMeme(cv.getContext("2d")!, m, variant, host);
  return new Promise((resolve, reject) => cv.toBlob((b) => (b ? resolve({ url: URL.createObjectURL(b), blob: b }) : reject(new Error("render failed"))), "image/png"));
}

function MemeCard({ m, host }: { m: Meme; host: string }) {
  const [variant, setVariant] = useState(0);
  const [img, setImg] = useState<{ url: string; blob: Blob } | null>(null);
  const [copied, setCopied] = useState(false);
  const [canCopy, setCanCopy] = useState(false);

  useEffect(() => { setCanCopy("ClipboardItem" in window && !!navigator.clipboard?.write); }, []);

  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    render(m, variant, host)
      .then((r) => { if (alive) { made = r.url; setImg(r); } else URL.revokeObjectURL(r.url); })
      .catch(() => null);
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [m, variant, host]);

  const copy = async () => {
    if (!img) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": img.blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* the browser refused the clipboard */ }
  };
  const post = `${m.tweet}\n\n${m.link}`;

  return (
    <article className="mm-card">
      <div className="mm-img">
        {img ? <img src={img.url} alt={m.tweet} width={SIZE} height={SIZE} /> : <div className="mm-wait">Drawing</div>}
      </div>
      <p className="mm-fact">{m.tweet}</p>
      <div className="mm-actions">
        {m.captions.length > 1 && <button className="btn" onClick={() => setVariant((v) => v + 1)}>Another caption</button>}
        {img && <a className="btn" href={img.url} download={`Talons Compass meme ${m.id}.png`}>Download</a>}
        {img && canCopy && <button className="btn" onClick={copy}>{copied ? "Copied" : "Copy image"}</button>}
        <a className="btn btn-ink" href={`https://x.com/intent/post?text=${encodeURIComponent(post)}`} target="_blank" rel="noreferrer">Post on X</a>
      </div>
    </article>
  );
}

export default function MemesPage() {
  const [state, setState] = useState<St>("loading");
  const [msg, setMsg] = useState("");
  const [memes, setMemes] = useState<Meme[]>([]);
  const [at, setAt] = useState<string | null>(null);
  const [host, setHost] = useState("");

  useEffect(() => {
    document.title = "Meme machine | Talons Compass";
    setHost(window.location.host);
    Promise.all([fetch("/api/memes").then(async (r) => ({ ok: r.ok, d: await r.json() })), loadMemeFonts()])
      .then(([{ ok, d }]) => {
        if (!ok) { setMsg(d.error || "Couldn't make the memes right now."); setState("error"); return; }
        setMemes(d.memes || []); setAt(d.at); setState("ready");
      })
      .catch(() => { setMsg("Couldn't make the memes right now. Try again in a minute."); setState("error"); });
  }, []);

  return (
    <>
      <section className="tr-head">
        <h1>Today&apos;s Solana market, as memes</h1>
        <p>
          Every number in these is live: launchpad counts, futures funding, the biggest movers, holders, flip prices and the reads of 276 strategies,
          from the CoinGecko API. The jokes are ours; the numbers are real. Copy one and paste it into a post.
        </p>
        {at && <p className="faint mm-at">Made at {new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} from live data and refreshed every 15 minutes. Not financial advice.</p>}
      </section>

      {state === "loading" && <p className="status loading">Pulling today&apos;s numbers from every Compass tool</p>}
      {state === "error" && <div className="banner" role="alert">{msg}</div>}
      {state === "ready" && host && (
        <section className="mm-grid">
          {memes.map((m) => <MemeCard key={m.id} m={m} host={host} />)}
        </section>
      )}
    </>
  );
}
