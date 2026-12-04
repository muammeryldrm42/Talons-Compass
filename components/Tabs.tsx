"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Direction" },
  { href: "/wallet", label: "Wallet" },
  { href: "/docs", label: "Docs" },
];

export function Tabs() {
  const path = usePathname();
  return (
    <nav className="tabs">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} className={`tab ${path === t.href ? "tab-on" : ""}`}>{t.label}</Link>
      ))}
    </nav>
  );
}
