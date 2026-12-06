"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Stand-alone tools live here, apart from the main tabs
export const TOOLS = [
  { href: "/daily", label: "Compass Daily", desc: "Today's Solana market in one report, with a ready X thread and share image" },
  { href: "/narratives", label: "Narratives", desc: "Which stories Solana is trading today: AI, cats, dogs, politics, launchpads, with their reads" },
  { href: "/briefing", label: "Solana AI briefing", desc: "CoinGecko's AI insights and news on Solana, with the Compass read on every token they mention" },
  { href: "/smart", label: "Smart money", desc: "The most profitable wallets on any token, whether they still hold, and what they hold now" },
  { href: "/stablecoins", label: "Stablecoin flows", desc: "How much stablecoin money is coming into or leaving Solana, coin by coin" },
  { href: "/treasuries", label: "SOL treasuries", desc: "Public companies holding SOL: cost, profit or loss, mNAV and every purchase" },
  { href: "/extension", label: "Browser extension", desc: "The Compass read next to every Solana token on X, DexScreener, Birdeye and more" },
];

export function ToolsMenu() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", click);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", click); document.removeEventListener("keydown", key); };
  }, [open]);

  const active = TOOLS.some((t) => t.href === path);
  return (
    <div className="tools" ref={ref}>
      <button className={`btn tools-btn ${active ? "tools-on" : ""}`} aria-expanded={open} aria-haspopup="true" aria-controls="tools-list" onClick={() => setOpen((o) => !o)}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        <span className="tools-label">Tools</span>
      </button>
      {open && (
        <ul id="tools-list" className="tools-list">
          {TOOLS.map((t) => (
            <li key={t.href}>
              <Link href={t.href} className={path === t.href ? "on" : ""}>
                <b>{t.label}</b>
                <span>{t.desc}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
