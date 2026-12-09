"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Stand-alone tools live here, apart from the main tabs, in groups
type Tool = { href: string; label: string; desc: string };
export const TOOL_GROUPS: { title: string; col: 0 | 1; tools: Tool[] }[] = [
  {
    title: "New tokens", col: 0, tools: [
      { href: "/launches", label: "Live launches", desc: "Every new Solana token the moment it launches, checked for rug signs as it trades" },
      { href: "/fresh", label: "Fresh and safe", desc: "Launched in the last 24 hours, safety checked, read once they have history" },
      { href: "/new-listings", label: "New on CoinGecko", desc: "Solana tokens CoinGecko listed this week, with checks and reads" },
      { href: "/launchpads", label: "Launchpads", desc: "Pump.fun, LetsBonk, Meteora DBC, Boop.fun: pace, volume, survival" },
    ],
  },
  {
    title: "Trader tools", col: 0, tools: [
      { href: "/check", label: "Check before buying", desc: "Paste a contract and your trade size: one report on safety, holders, price impact and the read" },
      { href: "/plan", label: "Position planner", desc: "Take-profit and stop levels from the chart, and a position size from your risk" },
      { href: "/positions", label: "Your positions", desc: "Alerts when a target or stop is hit, or a token starts to look like a rug" },
      { href: "/multi", label: "Multi chart", desc: "Up to four charts side by side, each with its Compass read" },
      { href: "/smart", label: "Smart money", desc: "The most profitable wallets on a token, and whether they still hold" },
      { href: "/briefing", label: "Solana AI briefing", desc: "CoinGecko's AI insights and news, with a read on every token named" },
    ],
  },
  {
    title: "Share", col: 0, tools: [
      { href: "/memes", label: "Meme machine", desc: "Today's Solana market as memes, every number live" },
      { href: "/video", label: "Token video", desc: "A 15 second vertical video of any token's chart, signals and read, for X and TikTok" },
      { href: "/extension", label: "Browser extension", desc: "The read next to every Solana token on X, DexScreener and more" },
    ],
  },
  {
    title: "Market", col: 1, tools: [
      { href: "/daily", label: "Compass Daily", desc: "Today's Solana market in one report, with an X thread and share image" },
      { href: "/searched", label: "Most searched", desc: "What people search on CoinGecko right now, next to the Compass read" },
      { href: "/narratives", label: "Narratives", desc: "Which stories Solana trades today: AI, cats, dogs, politics" },
      { href: "/holders", label: "Holder growth", desc: "Solana tokens gaining or losing holders this week, with the read" },
      { href: "/dilution", label: "Supply and dilution", desc: "How much of each token's supply isn't circulating yet" },
      { href: "/insiders", label: "Insider wallets", desc: "What team, treasury and investor wallets did with their supply in the last 30 days" },
      { href: "/futures", label: "Futures", desc: "Open interest and funding on Solana tokens, and when the crowd bets against the chart" },
      { href: "/dexes", label: "DEX share", desc: "Which Solana DEX gets the volume, and who is gaining now" },
      { href: "/ath", label: "Distance from high", desc: "How far big Solana tokens are from their all-time high" },
      { href: "/stablecoins", label: "Stablecoin flows", desc: "Stablecoin money coming into or leaving Solana" },
      { href: "/treasuries", label: "SOL treasuries", desc: "Public companies holding SOL: cost, profit, mNAV, purchases" },
    ],
  },
];
export const TOOLS: Tool[] = TOOL_GROUPS.flatMap((g) => g.tools);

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
        <div id="tools-list" className="tools-list">
          {[0, 1].map((col) => (
            <div key={col} className="tools-col">
              {TOOL_GROUPS.filter((g) => g.col === col).map((g) => (
                <section key={g.title} className="tools-group" aria-labelledby={`tg-${g.title.replace(/\s/g, "")}`}>
                  <h3 id={`tg-${g.title.replace(/\s/g, "")}`}>{g.title}</h3>
                  <ul>
                    {g.tools.map((t) => (
                      <li key={t.href}>
                        <Link href={t.href} className={path === t.href ? "on" : ""} aria-current={path === t.href ? "page" : undefined}>
                          <b>{t.label}</b>
                          <span>{t.desc}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
