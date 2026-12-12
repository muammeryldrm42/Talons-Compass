"use client";
import { useEffect, useState } from "react";
import { loadTokenInfo } from "@/lib/tokenInfoClient";

interface Info {
  available: boolean;
  gtScore: number | null;
  gtDetails: Record<string, number | null>;
  verified: boolean;
  mintAuthority: boolean | null;
  freezeAuthority: boolean | null;
  honeypot: boolean | null;
  holders: { count: number | null; top10: number | null; next10: number | null; next20: number | null; rest: number | null; updated: string | null };
  devHoldingPct: number | null;
  realHolders: {
    top10: number; walletsCounted: number; scanned: number;
    pools: { count: number; pct: number }; exchanges: { count: number; pct: number }; burned: { count: number; pct: number };
  } | null;
  description: string;
  links: { label: string; url: string }[];
}

type Level = "good" | "warn" | "bad" | "unknown";
interface Check { label: string; value: string; level: Level; note?: string }

const pct = (n: number) => `${n >= 10 ? n.toFixed(0) : n.toFixed(1)}%`;

function checks(i: Info, isStock: boolean): Check[] {
  const out: Check[] = [];
  out.push(i.mintAuthority === null
    ? { label: "Mint authority", value: "Not reported", level: "unknown" }
    : i.mintAuthority
      ? { label: "Mint authority", value: "Active", level: "warn", note: "The issuer can create new tokens and dilute holders." }
      : { label: "Mint authority", value: "Revoked", level: "good", note: "No one can create new tokens." });
  out.push(i.freezeAuthority === null
    ? { label: "Freeze authority", value: "Not reported", level: "unknown" }
    : i.freezeAuthority
      ? isStock
        ? { label: "Freeze authority", value: "Active", level: "unknown", note: "Normal for tokenized stocks, the issuer keeps it for compliance." }
        : { label: "Freeze authority", value: "Active", level: "bad", note: "The issuer can freeze wallets, so holders may not be able to sell." }
      : { label: "Freeze authority", value: "Revoked", level: "good", note: "No one can freeze holders' tokens." });
  out.push(i.honeypot === null
    ? { label: "Honeypot check", value: "Not checked", level: "unknown" }
    : i.honeypot
      ? { label: "Honeypot check", value: "Flagged", level: "bad", note: "CoinGecko flags this token as one holders may not be able to sell." }
      : { label: "Honeypot check", value: "Not flagged", level: "good" });
  const r = i.realHolders;
  if (r && r.walletsCounted > 0) {
    const parts: string[] = [];
    if (r.pools.count) parts.push(`${r.pools.count} liquidity pool and program account${r.pools.count > 1 ? "s" : ""} (${pct(r.pools.pct)})`);
    if (r.exchanges.count) parts.push(`${r.exchanges.count} exchange wallet${r.exchanges.count > 1 ? "s" : ""} (${pct(r.exchanges.pct)})`);
    if (r.burned.count) parts.push(`burned tokens (${pct(r.burned.pct)})`);
    out.push({
      label: "Top 10 holders", value: `${pct(r.top10)} of supply`,
      level: r.top10 >= 50 ? "bad" : r.top10 >= 20 ? "warn" : "good",
      note: parts.length
        ? `Real wallets only. Left out: ${parts.join(", ")}.${r.walletsCounted < 10 ? ` Only ${r.walletsCounted} wallets in the top ${r.scanned}.` : ""}`
        : "Real wallets only. No pools or exchange wallets among the largest holders.",
    });
  } else {
    const t10 = i.holders.top10;
    if (t10 !== null) {
      out.push({
        label: "Top 10 holders", value: `${pct(t10)} of supply`,
        level: t10 >= 80 ? "bad" : t10 >= 30 ? "warn" : "good",
        note: "Includes liquidity pools and exchanges: CoinGecko's holder list wasn't available to separate them.",
      });
    }
  }
  if (i.devHoldingPct !== null) {
    out.push({ label: "Developer holds", value: pct(i.devHoldingPct), level: i.devHoldingPct >= 10 ? "warn" : "good" });
  }
  return out;
}

export function SafetyPanel({ mint, isStock }: { mint: string; isStock: boolean }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "none" | "error">("loading");

  useEffect(() => {
    let alive = true;
    setState("loading"); setInfo(null);
    loadTokenInfo(mint)
      .then(({ ok, data: d }) => {
        if (!alive) return;
        if (!ok) { setState("error"); return; }
        if (!d.available) { setState("none"); return; }
        setInfo(d); setState("ready");
      })
      .catch(() => { if (alive) setState("error"); });
    return () => { alive = false; };
  }, [mint]);

  return (
    <section className="safety" aria-labelledby="safety-h">
      <h2 id="safety-h" className="safety-h">Token safety</h2>
      {state === "loading" && <p className="muted loading">Checking this token on CoinGecko</p>}
      {state === "none" && <p className="muted">CoinGecko has no safety data for this token yet.</p>}
      {state === "error" && <p className="muted">Couldn&apos;t load safety data right now. Reload the page to try again.</p>}
      {state === "ready" && info && <SafetyBody info={info} isStock={isStock} />}
    </section>
  );
}

function SafetyBody({ info, isStock }: { info: Info; isStock: boolean }) {
  const list = checks(info, isStock);
  const s = info.gtScore;
  const level: Level = s === null ? "unknown" : s >= 70 ? "good" : s >= 40 ? "warn" : "bad";
  const h = info.holders;
  const segs = [
    { k: "Top 10", v: h.top10, c: "seg-a" },
    { k: "11 to 20", v: h.next10, c: "seg-b" },
    { k: "21 to 40", v: h.next20, c: "seg-c" },
    { k: "Everyone else", v: h.rest, c: "seg-d" },
  ].filter((x) => x.v !== null && x.v > 0) as { k: string; v: number; c: string }[];
  const total = segs.reduce((a, x) => a + x.v, 0);

  return (
    <div className="safety-grid">
      <div className="safety-score">
        <div className={`gt-num lvl-${level}`}>{s === null ? "-" : Math.round(s)}<span>/100</span></div>
        <div className="gt-label">GeckoTerminal score{info.verified ? ", verified" : ""}</div>
        <div className="gt-bar" aria-hidden="true"><i className={`lvl-bg-${level}`} style={{ width: `${Math.max(0, Math.min(100, s ?? 0))}%` }} /></div>
        <p className="faint gt-note">CoinGecko&apos;s rating from pool depth, trading, token age, project info and holder spread.</p>
      </div>

      <ul className="safety-checks">
        {list.map((c) => (
          <li key={c.label}>
            <span className={`dot lvl-bg-${c.level}`} aria-hidden="true" />
            <div>
              <div className="sc-row"><span>{c.label}</span><b className={`lvl-${c.level}`}>{c.value}</b></div>
              {c.note && <div className="faint sc-note">{c.note}</div>}
            </div>
          </li>
        ))}
      </ul>

      <div className="safety-holders">
        <div className="sc-row"><span>Holders</span><b className="num">{h.count !== null ? h.count.toLocaleString("en-US") : "Not reported"}</b></div>
        {segs.length > 0 && (
          <>
            <div className="faint hold-cap">Supply spread across all addresses, pools and exchanges included</div>
            <div className="hold-bar" role="img" aria-label={segs.map((x) => `${x.k} ${pct(x.v)}`).join(", ")}>
              {segs.map((x) => <i key={x.k} className={x.c} style={{ width: `${(x.v / total) * 100}%` }} />)}
            </div>
            <ul className="hold-key">
              {segs.map((x) => <li key={x.k}><i className={x.c} aria-hidden="true" />{x.k} <b className="num">{pct(x.v)}</b></li>)}
            </ul>
          </>
        )}
        {info.links.length > 0 && (
          <div className="safety-links">
            {info.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="btn">{l.label}</a>)}
          </div>
        )}
      </div>

      {info.description && <p className="safety-desc muted">{info.description}</p>}
    </div>
  );
}
