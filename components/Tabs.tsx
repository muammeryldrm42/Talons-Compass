"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getWatchlist, onWatchlistChange } from "@/lib/watchlist";

const TABS = [
  { href: "/", label: "Direction" },
  { href: "/map", label: "Map" },
  { href: "/sectors", label: "Sectors" },
  { href: "/screener", label: "Screener" },
  { href: "/watchlist", label: "Watchlist" },
  { href: "/wallet", label: "Wallet" },
  { href: "/docs", label: "Docs" },
];

export function Tabs() {
  const path = usePathname();
  const [count, setCount] = useState(0);
  useEffect(() => {
    const sync = () => setCount(getWatchlist().length);
    sync();
    return onWatchlistChange(sync);
  }, []);
  return (
    <nav className="tabs">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} className={`tab ${path === t.href ? "tab-on" : ""}`}>
          {t.label}{t.href === "/watchlist" && count > 0 && <span className="tab-count">{count}</span>}
        </Link>
      ))}
    </nav>
  );
}
