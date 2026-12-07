"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { TokenLogo } from "@/components/TokenLogo";

interface Item { mint: string; symbol: string; image: string | null; change: number; dir: string; strong: boolean }

const LABEL: Record<string, string> = { bullish: "Buy", bearish: "Sell", neutral: "Neutral" };
const REFRESH_MS = 120_000;

// A scrolling band of Compass reads for the most traded Solana tokens.
// Uses the same cached scan as the home page, so it costs no extra CoinGecko calls.
export function Ticker() {
  const [items, setItems] = useState<Item[]>([]);
  const [at, setAt] = useState("");

  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        // Most traded first; the trending list fills in if that comes back short
        let d: any = null;
        for (const list of ["top", "trending"]) {
          const r = await fetch(`/api/scan?list=${list}`);
          if (!r.ok) continue;
          d = await r.json();
          if ((d.tokens || []).length >= 5) break;
        }
        if (!d) return;
        const out: Item[] = [];
        for (const t of d.tokens || []) {
          const rd = d.reads?.[t.address];
          if (!rd || "error" in rd || !rd.overall?.tfAvailable) continue;
          out.push({ mint: t.mint, symbol: t.mint === "So11111111111111111111111111111111111111112" ? "SOL" : t.symbol, image: t.image, change: t.change24h, dir: rd.overall.dir, strong: rd.overall.strong });
        }
        if (alive && out.length) { setItems(out); setAt(d.at); }
      } catch { /* keep the last band */ }
    };
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => { alive = false; clearInterval(id); };
  }, []);

  if (!items.length) return <div className="tk tk-empty" aria-hidden="true" />;

  const row = (copy: number) => items.map((t) => (
    <li key={`${copy}-${t.mint}`} aria-hidden={copy > 0 || undefined}>
      <Link href={`/token/${t.mint}`} tabIndex={copy > 0 ? -1 : undefined} className="tk-item">
        <TokenLogo src={t.image} symbol={t.symbol} size={16} />
        <b>{t.symbol}</b>
        <span className={`tk-call tk-${t.dir}`}>{t.strong ? `Strong ${LABEL[t.dir].toLowerCase()}` : LABEL[t.dir]}</span>
        <span className={`num ${t.change >= 0 ? "up" : "down"}`}>{t.change >= 0 ? "+" : ""}{t.change.toFixed(1)}%</span>
      </Link>
    </li>
  ));

  return (
    <nav className="tk" aria-label="Compass reads for the most traded Solana tokens">
      <div className="tk-track" style={{ animationDuration: `${Math.max(30, items.length * 4)}s` }}>
        <ul>{row(0)}</ul>
        <ul>{row(1)}</ul>
      </div>
      <span className="tk-note" title={at ? `Updated ${new Date(at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}` : undefined}>Compass reads</span>
    </nav>
  );
}
