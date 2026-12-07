"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { futuresNote, fundingTxt } from "@/lib/futuresNote";

interface Fut { found: boolean; openInterest: number; oiChange24h: number | null; funding: number | null; volume: number | null }
const usd = (n: number | null) => (n === null ? "-" : n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${(n / 1e3).toFixed(0)}K`);

// Shown only for tokens that have futures
export function FuturesBox({ mint, symbol, read }: { mint: string; symbol: string; read: string | null }) {
  const [f, setF] = useState<Fut | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/futures?mint=${mint}`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (alive && d?.found) setF(d); }).catch(() => {});
    return () => { alive = false; };
  }, [mint]);
  if (!f) return null;
  const note = futuresNote(f, read);
  return (
    <section className={`sm-link fu-box ${note?.risk ? "fu-risk-box" : ""}`} aria-label={`${symbol} futures`}>
      <span>
        <b>{symbol} futures:</b> {usd(f.openInterest)} open interest{f.oiChange24h !== null ? ` (${f.oiChange24h >= 0 ? "+" : ""}${f.oiChange24h.toFixed(0)}% in 24h)` : ""}, funding {fundingTxt(f.funding)}.
        {note ? ` ${note.text}` : ""}
      </span>
      <Link className="btn" href="/futures">All futures</Link>
    </section>
  );
}
