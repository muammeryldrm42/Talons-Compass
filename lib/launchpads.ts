// Solana launchpads compared: launch pace, today's volume, the best launch of the
// day, and how many tokens launched about a day ago are still trading.
// CoinGecko lists each launchpad as its own DEX id on Solana.
import { cg, tokenImages, toPoolRow, PoolRow, isStable } from "@/lib/cg";

export const LAUNCHPADS = [
  { id: "pump-fun", dexes: ["pump-fun"], name: "Pump.fun", note: "Bonding curve on pump.fun; tokens graduate to PumpSwap" },
  { id: "raydium-launchlab", dexes: ["raydium-launchlab", "letsbonk-fun"], name: "LetsBonk", note: "Raydium LaunchLab, home of letsbonk.fun" },
  { id: "stonkfun", dexes: ["stonkfun"], name: "StonkFun", note: "Bonding curve launchpad on stonk.fun" },
  { id: "bags-fm", dexes: ["bags-fm"], name: "Bags.fm", note: "Creator coins launched on bags.fm" },
  { id: "meteora-dbc", dexes: ["meteora-dbc"], name: "Meteora DBC", note: "Meteora dynamic bonding curve, used by Believe and other launch apps" },
  { id: "moonshot", dexes: ["moonshot"], name: "Moonshot", note: "Bonding curve on Moonshot, trading in USDC" },
] as const;

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const SAMPLE = 30;           // tokens launched just over a day ago, checked for life
const STALE_H = 6;           // newest launch older than this while today's list has fresher ones: the sorted list is behind
const LIFE_MAX_AGE_H = 30;   // a "day old" sample older than this is not a day-old sample
const FEED_PAGES = 5;        // newest Solana pools across every DEX, 20 per page

// The newest Solana pools across every DEX, from the same feed Live launches uses.
// It is current even when the launchpad lists sorted by creation time fall behind.
type FeedRow = { dex: string; at: number };
async function newPoolsFeed(): Promise<FeedRow[]> {
  // A page that fails once (rate limit under load) is asked again after a short pause
  const page = (i: number) => cg<any>(`/onchain/networks/solana/new_pools?include=dex&page=${i + 1}`, 60)
    .catch(() => new Promise((r) => setTimeout(r, 700)).then(() => cg<any>(`/onchain/networks/solana/new_pools?include=dex&page=${i + 1}`, 60)))
    .catch(() => null);
  const pages = await Promise.all(Array.from({ length: FEED_PAGES }, (_, i) => page(i)));
  const out: FeedRow[] = [];
  for (const j of pages) for (const p of j?.data || []) {
    const at = Date.parse(p?.attributes?.pool_created_at || "");
    const dex = String(p?.relationships?.dex?.data?.id || "");
    if (Number.isFinite(at) && dex) out.push({ dex, at });
  }
  return out;
}
const ALIVE_H1_USD = 50;     // traded at least this much in the last hour on its busiest pool

function mf(dex: string, extra: Record<string, string>) {
  return `/onchain/pools/megafilter?${new URLSearchParams({ networks: "solana", dexes: dex, include: "base_token", ...extra }).toString()}`;
}
// One megafilter page for a launchpad. A launchpad listed under two DEX ids (LetsBonk) asks
// for each id and merges the answers in the same order the single call would use.
async function mfPage(dexes: readonly string[], extra: Record<string, string>, revalidate: number): Promise<any> {
  if (dexes.length === 1) return cg<any>(mf(dexes[0], extra), revalidate);
  const parts = await Promise.all(dexes.map((d) => cg<any>(mf(d, extra), revalidate).catch(() => null)));
  if (parts.every((p) => !p)) throw new Error("No launchpad data");
  const key = extra.sort === "pool_created_at_desc"
    ? (p: any) => Date.parse(p?.attributes?.pool_created_at || "") || 0
    : (p: any) => num(p?.attributes?.volume_usd?.h24);
  const data = parts.flatMap((p) => p?.data || []).sort((a, b) => key(b) - key(a));
  const included = parts.flatMap((p) => p?.included || []);
  return { data, included };
}
const rowsOf = (j: any): PoolRow[] => { const imgs = tokenImages(j); return ((j?.data || []) as any[]).map((p) => toPoolRow(p, imgs)).filter((r): r is PoolRow => !!r && !!r.mint && !isStable(r.symbol, r.mint)); };

const FEED_MIN = 20; // fewer rows than this and the feed can't measure a pace

async function one(lp: (typeof LAUNCHPADS)[number], feed: FeedRow[]) {
  const [newest, today1, today2, older1, older2] = await Promise.all([
    mfPage(lp.dexes, { sort: "pool_created_at_desc", page: "1" }, 0).catch(() => null),
    mfPage(lp.dexes, { sort: "h24_volume_usd_desc", pool_created_hour_max: "24", page: "1" }, 300).catch(() => null),
    mfPage(lp.dexes, { sort: "h24_volume_usd_desc", pool_created_hour_max: "24", page: "2" }, 300).catch(() => null),
    mfPage(lp.dexes, { sort: "pool_created_at_desc", pool_created_hour_min: "24", page: "1" }, 0).catch(() => null),
    mfPage(lp.dexes, { sort: "pool_created_at_desc", pool_created_hour_min: "24", page: "2" }, 0).catch(() => null),
  ]);
  if (!newest && !today1) return null;

  // Today's launches by volume
  const seen = new Set<string>();
  const today = [...rowsOf(today1), ...rowsOf(today2)].filter((r) => !seen.has(r.mint) && seen.add(r.mint));

  // Launch pace. First from the newest-pools feed: launches on this launchpad among the
  // newest pools on Solana, over the time those pools span.
  const now = Date.now();
  const mine = feed.filter((f) => (lp.dexes as readonly string[]).includes(f.dex)).map((f) => f.at).sort((a, b) => b - a);
  const feedSpanH = feed.length >= FEED_MIN ? (now - Math.min(...feed.map((f) => f.at))) / 3.6e6 : 0;
  let perHour: number | null = null, lastLaunchMin: number | null = null, paceWindowMin: number | null = null;
  if (feedSpanH > 0 && mine.length >= 2) {
    perHour = mine.length / feedSpanH;
    lastLaunchMin = Math.max(0, (now - mine[0]) / 60000);
  } else if (feed.length < FEED_MIN) {
    // The newest-pools feed is down: the launchpad lists sorted by creation time lag far behind
    // on busy launchpads (Pump.fun would show a few an hour instead of hundreds), so no pace is
    // shown rather than a wrong one
  } else {
    // Then from the launchpad's own list sorted by creation time, unless that list is behind:
    // its newest launch is hours old while today's list already has fresher ones.
    const fresh = rowsOf(newest).map((r) => Date.parse(r.createdAt || "")).filter(Number.isFinite).sort((a, b) => b - a);
    const newestToday = Math.max(0, ...today.map((r) => Date.parse(r.createdAt || "")).filter(Number.isFinite));
    const behind = fresh.length > 0 && now - fresh[0] > STALE_H * 3.6e6 && newestToday > fresh[0];
    if (!behind && fresh.length >= 2) {
      const spanH = (fresh[0] - fresh[fresh.length - 1]) / 3.6e6;
      // No launch in the last day: old gaps between launches are not today's pace
      const idle = now - fresh[0] > 24 * 3.6e6;
      perHour = spanH > 0 && !idle ? (fresh.length - 1) / spanH : null;
      lastLaunchMin = Math.max(0, (now - fresh[0]) / 60000);
    } else if (feedSpanH > 0) {
      // Too few launches to measure: say how long the feed looked without one
      // One launch in a few minutes is no pace, and none is no pace either
      perHour = null;
      lastLaunchMin = mine.length ? Math.max(0, (now - mine[0]) / 60000) : null;
      paceWindowMin = Math.round(feedSpanH * 60);
    }
  }
  const clean = today.filter((r) => !r.risks.some((x) => /fake|staged|too fast|not be able to sell/i.test(x)));
  const volume = clean.reduce((a, r) => a + r.volume24h, 0);
  const best = [...clean].filter((r) => r.liquidity >= 20_000).sort((a, b) => b.change24h - a.change24h)[0] || null;
  const up = clean.filter((r) => r.change24h > 0).length;

  // Life check: tokens launched just over 24 hours ago, on any pool, not only the launchpad's
  const s2 = new Set<string>();
  const sample = [...rowsOf(older1), ...rowsOf(older2)].filter((r) => !s2.has(r.mint) && s2.add(r.mint)).slice(0, SAMPLE);
  let alive: number | null = null, graduated: number | null = null, sampleAgeH: number | null = null;
  const ages = sample.map((r) => (Date.now() - Date.parse(r.createdAt || "")) / 3.6e6).filter(Number.isFinite);
  sampleAgeH = ages.length ? ages.reduce((a, x) => a + x, 0) / ages.length : null;
  // A sample far older than a day means CoinGecko's list sorted by creation time is behind
  const lifeBehind = sampleAgeH !== null && sampleAgeH > LIFE_MAX_AGE_H && today.length > 0;
  // Nothing launched today and the "day old" sample is far older: there were no launches a day ago
  const lifeNone = sampleAgeH !== null && sampleAgeH > LIFE_MAX_AGE_H && !today.length;
  if (sample.length && !lifeBehind && !lifeNone) {
    try {
      const j = await cg<any>(`/onchain/networks/solana/tokens/multi/${sample.map((r) => r.mint).join(",")}?include=top_pools`, 600);
      const pools = new Map<string, any>();
      for (const inc of j?.included || []) if (inc?.type === "pool") pools.set(inc.id, inc);
      alive = 0; graduated = 0; let gradKnown = false;
      for (const t of j?.data || []) {
        const tops: any[] = t?.relationships?.top_pools?.data || [];
        const h1 = Math.max(0, ...tops.map((p) => num(pools.get(p.id)?.attributes?.volume_usd?.h1)));
        if (h1 >= ALIVE_H1_USD) alive++;
        const lpd = t?.attributes?.launchpad_details;
        if (lpd && typeof lpd.completed === "boolean") { gradKnown = true; if (lpd.completed) graduated++; }
      }
      if (!gradKnown) graduated = null;
    } catch { alive = null; graduated = null; }
  }

  return {
    id: lp.id, name: lp.name, note: lp.note,
    perHour, lastLaunchMin, paceWindowMin,
    today: { counted: clean.length, capped: today.length >= 40, volume, up, best: best && { symbol: best.symbol, mint: best.mint, image: best.image, change24h: best.change24h, liquidity: best.liquidity, volume24h: best.volume24h },
      top: clean.slice(0, 5).map((r) => ({ symbol: r.symbol, mint: r.mint, image: r.image, change24h: r.change24h, volume24h: r.volume24h })) },
    life: lifeBehind ? { sample: 0, alive: null, graduated: null, ageH: null, behind: true }
      : lifeNone ? { sample: 0, alive: null, graduated: null, ageH: null, behind: false }
      : { sample: sample.length, alive, graduated, ageH: sampleAgeH, behind: false },
  };
}

export async function launchpads() {
  const feed = await newPoolsFeed().catch(() => [] as FeedRow[]);
  const list = (await Promise.all(LAUNCHPADS.map((lp) => one(lp, feed).catch(() => null)))).filter((x): x is NonNullable<Awaited<ReturnType<typeof one>>> => !!x);
  if (!list.length) throw new Error("CoinGecko launchpad data is unavailable right now (megafilter needs the Analyst plan)");
  const total = list.reduce((a, l) => a + l.today.volume, 0);
  const out = list.map((l) => ({ ...l, share: total ? (l.today.volume / total) * 100 : 0 })).sort((a, b) => b.today.volume - a.today.volume);
  return { launchpads: out, totalVolume: total, aliveRule: ALIVE_H1_USD, paceLive: feed.length >= FEED_MIN, at: new Date().toISOString() };
}
