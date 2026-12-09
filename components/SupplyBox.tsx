"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

// One line on the token page: holders and their trend, and how much supply is still to come
export function SupplyBox({ mint, symbol }: { mint: string; symbol: string }) {
  const [h, setH] = useState<any>(null);
  const [d, setD] = useState<any>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/holders-growth?mint=${mint}`).then((r) => (r.ok ? r.json() : null)).then((x) => { if (alive && x?.found) setH(x); }).catch(() => {});
    fetch(`/api/dilution?mint=${mint}`).then((r) => (r.ok ? r.json() : null)).then((x) => { if (alive && x?.found) setD(x); }).catch(() => {});
    return () => { alive = false; };
  }, [mint]);
  if (!h && !d) return null;
  const g = h ? (h.pct7d ?? h.pct24h) : null;
  const parts: string[] = [];
  // A change that rounds to 0.0% is "unchanged", not "up 0.0%" or "down 0.0%"
  const when = h && h.pct7d !== null ? "this week" : "today";
  if (h) parts.push(`${h.holders.toLocaleString("en-US")} holders${g !== null ? (Math.abs(g) < 0.05 ? `, unchanged ${when}` : `, ${g > 0 ? "up" : "down"} ${Math.abs(g).toFixed(1)}% ${when}`) : ""}`);
  if (d?.circulatingPct != null) parts.push(`${d.circulatingPct.toFixed(0)}% of supply circulating`);
  if (d?.fdvRatio != null && d.fdvRatio >= 1.05) parts.push(`fully diluted value ${d.fdvRatio.toFixed(1)}x market cap`);
  const heavy = d && ((d.circulatingPct != null && d.circulatingPct < 50) || (d.fdvRatio != null && d.fdvRatio >= 3));
  return (
    <section className={`sm-link ${heavy ? "fu-risk-box" : ""}`} aria-label={`${symbol} holders and supply`}>
      <span><b>{symbol}:</b> {parts.join("; ")}.{heavy ? " Most of the supply is still to come." : ""}</span>
      <span className="sb-links">
        {h && <Link className="btn" href="/holders">Holder growth</Link>}
        {d && <Link className="btn" href="/dilution">Dilution</Link>}
      </span>
    </section>
  );
}
