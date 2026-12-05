"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Stand-alone tools live here, apart from the main tabs
export const TOOLS = [
  { href: "/treasuries", label: "SOL treasuries", desc: "Public companies holding SOL: cost, profit or loss, mNAV and every purchase" },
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
