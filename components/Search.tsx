"use client";
import { useEffect, useRef, useState } from "react";
import { Token, fmtUsd } from "@/lib/format";

// Search Solana tokens by name, symbol or mint. Picking one adds it to the table.
export function Search({ onPick, disabled }: { onPick: (t: Token) => void; disabled?: boolean }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<Token[]>([]);
  const [err, setErr] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setItems([]); setErr(""); return; }
    const isMint = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(term);
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true); setErr("");
      try {
        const r = await fetch(isMint ? `/api/universe?mint=${term}` : `/api/universe?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        const d = await r.json();
        if (!r.ok) { setErr(d.error || "Search didn't work. Try again."); setItems([]); }
        else setItems(d.tokens || []);
      } catch (e: any) {
        if (e?.name !== "AbortError") setErr("Search didn't work. Check your connection and try again.");
      } finally { setLoading(false); }
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);

  return (
    <div ref={box} className="search">
      <input
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
        placeholder="Search any Solana token by name or mint"
        aria-label="Search Solana tokens"
        disabled={disabled}
      />
      {open && q.trim().length >= 2 && (
        <div className="drop" role="listbox">
          {loading && <div className="drop-note loading">Searching Solana pools</div>}
          {!loading && err && <div className="drop-note" style={{ color: "var(--sell)" }}>{err}</div>}
          {!loading && !err && items.length === 0 && <div className="drop-note">No Solana pool matches “{q.trim()}”.</div>}
          {!loading && items.map((p) => (
            <button key={p.address} className="drop-item" onMouseDown={(e) => { e.preventDefault(); onPick(p); setOpen(false); setQ(""); }}
              onKeyDown={(e) => { if (e.key === "Enter") { onPick(p); setOpen(false); setQ(""); } }}>
              <span style={{ fontWeight: 600 }}>{p.name}</span>
              <span className="faint num">{fmtUsd(p.liquidity)} liquidity</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
