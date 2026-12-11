// Fresh and safe: Solana tokens whose first pools opened in the last 24 hours,
// each run through a safety check and, when there is enough history, the Compass read.
import { cg, tokenImages, isStable, WSOL_MINT, PoolRow, RISK_MIN_LIQUIDITY, markCopycats } from "@/lib/cg";
import { dedupe } from "@/lib/universe";
import { readPool } from "@/lib/read";
import { coinIdForMint } from "@/lib/insights";
import { realTop10 } from "@/lib/holders";

export const FRESH_HOURS = 24;
export const MIN_LIQUIDITY = 10_000;
export const MIN_VOLUME = 10_000;
export const TOP10_CAUTION = 30; // percent of supply in the 10 largest real wallets
export const TOP10_DANGER = 50;
const CANDIDATES = 36;
const OLDEST_HOURS = FRESH_HOURS + 2; // a token whose first pool is older than this launched earlier
const PARALLEL = 8;

export type CheckState = "pass" | "warn" | "fail" | "unknown";
export interface Check { key: string; label: string; state: CheckState; note: string }
export type Verdict = "safe" | "caution" | "danger";

export interface FreshToken extends PoolRow {
  ageHours: number | null;
  verdict: Verdict;
  checks: Check[];
  gtScore: number | null;
  top10: number | null;
  read: { dir: string; strong: boolean; score: number; tf: Record<string, string | null> } | null;
}

const usd = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1e3)}K`);
const num = (v: unknown) => { const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN; return Number.isFinite(n) ? n : null; };
const authority = (v: unknown): boolean | null => (v === null || v === undefined || v === "unknown" ? null : v === false || v === "no" || v === "" ? false : true);

function checksFor(t: PoolRow, info: any, holders: { top10: number; wallets: number } | null) {
  const a = info?.data?.attributes || {};
  const mintA = info ? authority(a.mint_authority) : null;
  const freezeA = info ? authority(a.freeze_authority) : null;
  const honey = a.is_honeypot === true || a.is_honeypot === "yes" ? true : a.is_honeypot === false || a.is_honeypot === "no" ? false : null;
  const gt = num(a.gt_score);
  const top10 = holders && holders.wallets ? holders.top10 : null;
  // Thin liquidity is normal on day one, so it is a caution; fake volume and one-sided trading fail
  const hard = t.risks.filter((r) => !/liquidity/i.test(r) || /fake/i.test(r));
  const fakeLiq = t.risks.some((r) => /fake liquidity/i.test(r));
  const checks: Check[] = [
    { key: "mint", label: "Mint", state: mintA === false ? "pass" : mintA ? "fail" : "unknown", note: mintA === false ? "Mint authority revoked, no new supply can be made" : mintA ? "Someone can still mint new tokens" : "Mint authority not reported" },
    { key: "freeze", label: "Freeze", state: freezeA === false ? "pass" : freezeA ? "fail" : "unknown", note: freezeA === false ? "Freeze authority revoked, wallets can't be frozen" : freezeA ? "Someone can freeze holders' tokens" : "Freeze authority not reported" },
    { key: "honeypot", label: "Sellable", state: honey === false ? "pass" : honey ? "fail" : "unknown", note: honey === false ? "Not flagged as a honeypot" : honey ? "Flagged as a honeypot: buyers may not be able to sell" : "Honeypot check not reported" },
    { key: "pool", label: "Trading", state: hard.length ? "fail" : "pass", note: hard.length ? hard.join(". ") : "No fake volume or one-sided trading seen" },
    { key: "liquidity", label: "Liquidity", state: fakeLiq ? "fail" : t.liquidity >= RISK_MIN_LIQUIDITY ? "pass" : "warn", note: fakeLiq ? `${usd(t.liquidity)} shown, but the pool holds nearly the whole supply: most of it is the token itself, not cash to sell into` : t.liquidity >= RISK_MIN_LIQUIDITY ? `${usd(t.liquidity)} in the pool` : `Only ${usd(t.liquidity)} in the pool, a large sale moves the price a lot` },
    {
      key: "holders", label: "Top 10",
      state: top10 === null ? "unknown" : top10 >= TOP10_DANGER ? "fail" : top10 >= TOP10_CAUTION ? "warn" : "pass",
      note: top10 === null ? "Holder list not available yet" : `The 10 largest wallets hold ${top10.toFixed(0)}% of supply, pools and exchanges left out`,
    },
  ];
  const fails = checks.filter((c) => c.state === "fail").length;
  const soft = checks.filter((c) => c.state === "warn" || c.state === "unknown").length;
  const verdict: Verdict = fails ? "danger" : soft ? "caution" : "safe";
  return { checks, verdict, gtScore: gt, top10 };
}

async function pool<T, R>(items: T[], fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: PARALLEL }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

export async function freshTokens() {
  const q = (page: number) => new URLSearchParams({
    networks: "solana", include: "base_token", page: String(page), sort: "h24_volume_usd_desc",
    pool_created_hour_max: String(FRESH_HOURS), reserve_in_usd_min: String(MIN_LIQUIDITY), h24_volume_usd_min: String(MIN_VOLUME),
  }).toString();
  const pages = await Promise.all([1, 2, 3].map((p) => cg<any>(`/onchain/pools/megafilter?${q(p)}`, 120).catch((e) => (p === 1 ? Promise.reject(e) : null))));
  const raw: any[] = [], imgs = new Map<string, string>();
  for (const j of pages) { if (!j) continue; raw.push(...(j.data || [])); tokenImages(j).forEach((v, k) => imgs.set(k, v)); }
  const scanned = raw.length;

  // A new pool for an old coin is not a new token: coins CoinGecko already lists are left out
  const rows = dedupe(raw, imgs).filter((t) => t.mint && t.mint !== WSOL_MINT && !isStable(t.symbol, t.mint));
  const listed = await pool(rows, (t) => coinIdForMint(t.mint).catch(() => null));
  // Several new tokens under one name are a token farm's copies: each gets the copycat flag
  const fresh = markCopycats(rows.filter((_, i) => !listed[i])).slice(0, CANDIDATES);

  const checked = await pool(fresh, async (t): Promise<FreshToken | null> => {
    // The token's oldest pool decides its age, not the pool the filter found
    const pools = await cg<any>(`/onchain/networks/solana/tokens/${t.mint}/pools?page=1`, 1800).catch(() => null);
    const born = ((pools?.data || []) as any[]).map((p) => Date.parse(p?.attributes?.pool_created_at)).filter(Number.isFinite);
    const first = born.length ? Math.min(...born, t.createdAt ? Date.parse(t.createdAt) : Infinity) : t.createdAt ? Date.parse(t.createdAt) : NaN;
    if (Number.isFinite(first) && Date.now() - first > OLDEST_HOURS * 3.6e6) return null;
    const [info, holders] = await Promise.all([
      cg<any>(`/onchain/networks/solana/tokens/${t.mint}/info`, 600).catch(() => null),
      realTop10(t.mint).catch(() => null),
    ]);
    const s = checksFor(t, info, holders);
    let read: FreshToken["read"] = null;
    if (s.verdict !== "danger") {
      try {
        const r = await readPool(t.address, t.mint);
        if (r.overall.tfAvailable) read = { dir: r.overall.dir, strong: r.overall.strong, score: Math.round(r.overall.score * 100) / 100, tf: Object.fromEntries(r.timeframes.map((x) => [x.tf, x.ok ? x.dir : null])) };
      } catch { /* too new or no candles */ }
    }
    const ageHours = Number.isFinite(first) ? Math.max(0, (Date.now() - first) / 3.6e6) : null;
    return { ...t, createdAt: Number.isFinite(first) ? new Date(first).toISOString() : t.createdAt, ageHours, ...s, read };
  });
  const tokens = checked.filter((t): t is FreshToken => !!t);
  const olderSkipped = checked.length - tokens.length;

  const count = { safe: 0, caution: 0, danger: 0 };
  for (const t of tokens) count[t.verdict]++;
  return { tokens, count, scanned, listedSkipped: rows.length - rows.filter((_, i) => !listed[i]).length, olderSkipped, at: new Date().toISOString() };
}
