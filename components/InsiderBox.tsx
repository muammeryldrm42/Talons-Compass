"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { STATUS_LABEL, summary } from "@/lib/insiderText";

// Shown only for tokens whose insider wallets CoinGecko lists
export function InsiderBox({ mint, symbol }: { mint: string; symbol: string }) {
  const [d, setD] = useState<any>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/insiders?mint=${mint}`).then((r) => (r.ok ? r.json() : null)).then((x) => { if (alive && x?.found) setD(x); }).catch(() => {});
    return () => { alive = false; };
  }, [mint]);
  if (!d) return null;
  return (
    <section className={`sm-link in-box in-${d.status}`} aria-label={`${symbol} insider wallets`}>
      <span><b>Insider wallets: {STATUS_LABEL[d.status].toLowerCase()}.</b> {summary(d, symbol)}</span>
      <Link className="btn" href="/insiders">All insider wallets</Link>
    </section>
  );
}
