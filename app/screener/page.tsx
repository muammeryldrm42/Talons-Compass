"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Token, fmtUsd, fmtPct } from "@/lib/format";
import { CapValue } from "@/components/CapValue";
import { NUM_FIELDS, CHECKS, SORTS, READS, DEFAULTS, PRESETS, Filters } from "@/lib/screener";
import { StarButton } from "@/components/StarButton";
import { TokenLogo } from "@/components/TokenLogo";
import { RowState, TfCell, OverallCell, DirResult } from "@/components/Reads";

const KEYS = [...NUM_FIELDS.map((n) => n.key), ...CHECKS.map((c) => c.key), "sort", "read", "risky"];

function age(iso?: string | null): string {
  if (!iso) return "-";
  const h = (Date.now() - new Date(iso).getTime()) / 3.6e6;
  if (!Number.isFinite(h) || h < 0) return "-";
  if (h < 1) return "<1h";
  if (h < 48) return `${Math.floor(h)}h`;
  const d = h / 24;
  if (d < 60) return `${Math.floor(d)}d`;
  if (d < 730) return `${Math.floor(d / 30)}mo`;
  return `${Math.floor(d / 365)}y`;
}

function matchesRead(r: RowState | undefined, want: string): boolean {
  if (want === "any") return true;
  if (r?.status !== "done" || !r.data || !r.data.overall.tfAvailable) return false;
  const o = r.data.overall;
  if (want === "buy") return o.dir === "bullish";
  if (want === "sell") return o.dir === "bearish";
  if (want === "strongbuy") return o.dir === "bullish" && o.strong;
  if (want === "strongsell") return o.dir === "bearish" && o.strong;
  return true;
}

export default function ScreenerPage() {
  return <Suspense fallback={null}><Screener /></Suspense>;
}

function Screener() {
  const router = useRouter();
  const sp = useSearchParams();
  const initial = (): Filters => {
    const has = KEYS.some((k) => sp.get(k) !== null);
    if (!has) return { ...DEFAULTS };
    const f: Filters = {};
    for (const k of KEYS) { const v = sp.get(k); if (v !== null) f[k] = v; }
    return { read: "any", risky: "hide", sort: "h24_trending", ...f };
  };
  const [form, setForm] = useState<Filters>(initial);
  const [applied, setApplied] = useState<Filters>(initial);
  const [tokens, setTokens] = useState<Token[]>([]);
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [open, setOpen] = useState(false); // filter fields on phones
  const runId = useRef(0);

  const query = (f: Filters, p: number) => {
    const q = new URLSearchParams();
    for (const n of NUM_FIELDS) if (f[n.key]) q.set(n.key, f[n.key]);
    for (const c of CHECKS) if (f[c.key] === "1") q.set(c.key, "1");
    if (f.sort) q.set("sort", f.sort);
    q.set("page", String(p));
    return q.toString();
  };

  const run = useCallback(async (f: Filters, p: number) => {
    const id = ++runId.current;
    if (p === 1) { setState("loading"); setTokens([]); setRows({}); setError(""); } else setLoadingMore(true);
    try {
      const r = await fetch(`/api/screener?${query(f, p)}`);
      const d = await r.json();
      if (id !== runId.current) return;
      if (!r.ok) {
        setError(d.missingKey ? "The CoinGecko API key is missing. Add COINGECKO_API_KEY to the server environment and redeploy."
          : /plan|upgrade|unauthori|forbidden|401|403/i.test(d.error || "") ? `The screener needs a CoinGecko plan with the megafilter endpoint (Analyst or higher). CoinGecko said: ${d.error}.`
          : `Couldn't run the screener: ${d.error || "request failed"}.`);
        setState("error"); setLoadingMore(false); return;
      }
      const list: Token[] = d.tokens || [];
      const got: Record<string, RowState> = {};
      for (const t of list) {
        const x = d.reads?.[t.address];
        got[t.address] = x && !x.error && x.overall ? { status: "done", data: x as DirResult } : { status: "error", error: x?.error || "no read" };
      }
      setTokens((prev) => {
        if (p === 1) return list;
        const seen = new Set(prev.map((t) => t.mint || t.address));
        return [...prev, ...list.filter((t) => !seen.has(t.mint || t.address))];
      });
      setRows((prev) => (p === 1 ? got : { ...prev, ...got }));
      setPage(p); setMore(!!d.more); setState("ready"); setLoadingMore(false);
    } catch {
      if (id === runId.current) { setError("Couldn't reach the server. Check your connection and try again."); setState("error"); setLoadingMore(false); }
    }
  }, []);

  useEffect(() => { document.title = "Screener | Talons Compass"; run(applied, 1); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const apply = (f: Filters) => {
    setForm(f); setApplied(f);
    const q = new URLSearchParams();
    for (const k of KEYS) if (f[k]) q.set(k, f[k]);
    router.replace(`/screener?${q.toString()}`, { scroll: false });
    run(f, 1);
  };

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const groups = Array.from(new Set(NUM_FIELDS.map((n) => n.group)));

  // Read and risk filters run here so changing them needs no new request
  const risky = tokens.filter((t) => (t.risks || []).length > 0).length;
  const view = tokens
    .filter((t) => applied.risky !== "hide" || !(t.risks || []).length)
    .filter((t) => matchesRead(rows[t.address], applied.read || "any"));
  const hiddenByRead = tokens.filter((t) => applied.risky !== "hide" || !(t.risks || []).length).length - view.length;

  return (
    <>
      <section className="scr-head">
        <h1>Screener</h1>
        <p>
          Set your own filters on every Solana pool CoinGecko tracks, then let Compass read what matches. Pool filters run on CoinGecko&apos;s onchain
          megafilter, and every result gets the full read on four timeframes.
        </p>
      </section>

      <div className="presets" role="group" aria-label="Preset filters">
        {PRESETS.map((p) => (
          <button key={p.label} className="preset" onClick={() => apply({ ...p.f })} title={p.note}>
            <b>{p.label}</b><span>{p.note}</span>
          </button>
        ))}
      </div>

      <form className={`scr-form ${open ? "scr-open" : ""}`} onSubmit={(e) => { e.preventDefault(); setOpen(false); apply(form); }}>
        <button type="button" className="btn scr-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <span>{open ? "Hide filters" : "Edit filters"}</span>
          <span className="faint">{KEYS.filter((k) => !["sort", "read", "risky"].includes(k) && applied[k]).length} set</span>
        </button>
        <div className="scr-fields">
          {groups.map((g) => (
            <fieldset key={g} className="scr-group">
              <legend>{g}</legend>
              <div className="scr-pair">
                {NUM_FIELDS.filter((n) => n.group === g).map((n) => (
                  <label key={n.key}>
                    <span>{n.label}</span>
                    <input inputMode="decimal" value={form[n.key] || ""} placeholder={n.unit === "usd" ? "$" : n.unit === "pct" ? "%" : "any"}
                      onChange={(e) => set(n.key, e.target.value.replace(/[^\d.\-]/g, ""))} />
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <fieldset className="scr-group">
            <legend>Quality checks</legend>
            {CHECKS.map((c) => (
              <label key={c.key} className="scr-check">
                <input type="checkbox" checked={form[c.key] === "1"} onChange={(e) => set(c.key, e.target.checked ? "1" : "")} /> {c.label}
              </label>
            ))}
          </fieldset>
          <fieldset className="scr-group">
            <legend>Sort and read</legend>
            <label className="scr-select"><span>Sort by</span>
              <select value={form.sort || "h24_trending"} onChange={(e) => set("sort", e.target.value)}>
                {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
            <label className="scr-select"><span>Compass read</span>
              <select value={form.read || "any"} onChange={(e) => set("read", e.target.value)}>
                {READS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
            </label>
            <label className="scr-check">
              <input type="checkbox" checked={form.risky === "hide"} onChange={(e) => set("risky", e.target.checked ? "hide" : "show")} /> Hide high risk pools
            </label>
          </fieldset>
        </div>
        <div className="scr-actions">
          <button type="submit" className="btn btn-ink">Scan pools</button>
          <button type="button" className="btn" onClick={() => apply({ ...DEFAULTS })}>Reset</button>
        </div>
      </form>

      {state === "error" && <div className="banner" role="alert">{error}</div>}
      <div className={`status ${state === "loading" ? "loading" : ""}`}>
        {state === "loading" ? "Filtering pools on CoinGecko and reading each one"
          : state === "ready" ? `${view.length} of ${tokens.length} pools shown${hiddenByRead > 0 ? `, ${hiddenByRead} hidden by the read filter` : ""}${applied.risky === "hide" && risky ? `, ${risky} high risk pool${risky === 1 ? "" : "s"} hidden` : ""}.` : ""}
      </div>

      {state === "ready" && view.length === 0 && (
        <div className="sheet empty">No pool matches these filters right now. Loosen a filter, change the read, or load more pools.</div>
      )}

      {view.length > 0 && (
        <div className="sheet">
          <table className="grid">
            <thead>
              <tr>
                <th>Token</th>
                <th className="hide-sm">Market cap</th>
                <th>24h</th>
                <th className="hide-sm">Liquidity</th>
                <th className="hide-sm">Volume</th>
                <th className="hide-sm">Age</th>
                <th className="hide-sm">4h</th>
                <th className="hide-sm">1d</th>
                <th>Overall</th>
              </tr>
            </thead>
            <tbody>
              {view.map((t) => {
                const go = () => router.push(`/token/${t.mint || t.address}`);
                return (
                  <tr key={t.address} className="row" tabIndex={0} onClick={go} onKeyDown={(e) => { if (e.key === "Enter") go(); }}>
                    <td>
                      <div className="tok-cell">
                        <StarButton mint={t.mint} pool={t.address} symbol={t.symbol} name={t.name} />
                        <TokenLogo src={t.image} symbol={t.symbol} />
                        <div>
                          <Link href={`/token/${t.mint || t.address}`} className="tok tok-link" onClick={(e) => e.stopPropagation()}>{t.symbol}</Link>
                          <div className="tok-sub">{t.name}{(t.risks || []).length ? <span className="risk-tag" title={(t.risks || []).join(". ")}> high risk</span> : null}</div>
                        </div>
                      </div>
                    </td>
                    <td className="hide-sm"><CapValue t={t} /></td>
                    <td className={t.change24h >= 0 ? "up" : "down"}>{fmtPct(t.change24h)}</td>
                    <td className="muted hide-sm">{fmtUsd(t.liquidity)}</td>
                    <td className="muted hide-sm">{fmtUsd(t.volume24h)}</td>
                    <td className="muted hide-sm">{age(t.createdAt)}</td>
                    <td className="hide-sm"><TfCell row={rows[t.address]} tf="4h" /></td>
                    <td className="hide-sm"><TfCell row={rows[t.address]} tf="1d" /></td>
                    <td><OverallCell row={rows[t.address]} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {state === "ready" && more && (
        <div className="scr-more">
          <button className="btn" disabled={loadingMore} onClick={() => run(applied, page + 1)}>
            {loadingMore ? "Reading the next 20 pools" : "Load 20 more pools"}
          </button>
        </div>
      )}
    </>
  );
}
