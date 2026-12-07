// Solana launchpads compared: launch pace, today's volume, the best launch of the
// day, and how many tokens launched about a day ago are still trading.
// CoinGecko lists each launchpad as its own DEX id on Solana.
import { cg, tokenImages, toPoolRow, PoolRow, isStable } from "@/lib/cg";

export const LAUNCHPADS = [
  { id: "pump-fun", name: "Pump.fun", note: "Bonding curve on pump.fun; tokens graduate to PumpSwap" },
  { id: "raydium-launchlab", name: "LetsBonk", note: "Raydium LaunchLab, home of letsbonk.fun" },
  { id: "meteora-dbc", name: "Meteora DBC", note: "Meteora dynamic bonding curve, used by Believe, Bags and others" },
  { id: "boop-fun", name: "Boop.fun", note: "Bonding curve on boop.fun" },
] as const;

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const SAMPLE = 30;           // tokens launched just over a day ago, checked for life
const ALIVE_H1_USD = 50;     // traded at least this much in the last hour on its busiest pool

function mf(dex: string, extra: Record<string, string>) {
  return `/onchain/pools/megafilter?${new URLSearchParams({ networks: "solana", dexes: dex, include: "base_token", ...extra }).toString()}`;
}
const rowsOf = (j: any): PoolRow[] => { const imgs = tokenImages(j); return ((j?.data || []) as any[]).map((p) => toPoolRow(p, imgs)).filter((r): r is PoolRow => !!r && !!r.mint && !isStable(r.symbol)); };

async function one(lp: (typeof LAUNCHPADS)[number]) {
  const [newest, today1, today2, older1, older2] = await Promise.all([
    cg<any>(mf(lp.id, { sort: "pool_created_at_desc", page: "1" }), 120).catch(() => null),
    cg<any>(mf(lp.id, { sort: "h24_volume_usd_desc", pool_created_hour_max: "24", page: "1" }), 300).catch(() => null),
    cg<any>(mf(lp.id, { sort: "h24_volume_usd_desc", pool_created_hour_max: "24", page: "2" }), 300).catch(() => null),
    cg<any>(mf(lp.id, { sort: "pool_created_at_desc", pool_created_hour_min: "24", page: "1" }), 600).catch(() => null),
    cg<any>(mf(lp.id, { sort: "pool_created_at_desc", pool_created_hour_min: "24", page: "2" }), 600).catch(() => null),
  ]);
  if (!newest && !today1) return null;

  // Launch pace from the spread of the newest launches
  const fresh = rowsOf(newest).map((r) => Date.parse(r.createdAt || "")).filter(Number.isFinite).sort((a, b) => b - a);
  const spanH = fresh.length >= 2 ? (fresh[0] - fresh[fresh.length - 1]) / 3.6e6 : 0;
  const perHour = spanH > 0 ? (fresh.length - 1) / spanH : null;
  const lastLaunchMin = fresh.length ? Math.max(0, (Date.now() - fresh[0]) / 60000) : null;

  // Today's launches by volume
  const seen = new Set<string>();
  const today = [...rowsOf(today1), ...rowsOf(today2)].filter((r) => !seen.has(r.mint) && seen.add(r.mint));
  const clean = today.filter((r) => !r.risks.some((x) => /fake volume|not be able to sell/i.test(x)));
  const volume = clean.reduce((a, r) => a + r.volume24h, 0);
  const best = [...clean].filter((r) => r.liquidity >= 20_000).sort((a, b) => b.change24h - a.change24h)[0] || null;
  const up = clean.filter((r) => r.change24h > 0).length;

  // Life check: tokens launched just over 24 hours ago, on any pool, not only the launchpad's
  const s2 = new Set<string>();
  const sample = [...rowsOf(older1), ...rowsOf(older2)].filter((r) => !s2.has(r.mint) && s2.add(r.mint)).slice(0, SAMPLE);
  let alive: number | null = null, graduated: number | null = null, sampleAgeH: number | null = null;
  if (sample.length) {
    const ages = sample.map((r) => (Date.now() - Date.parse(r.createdAt || "")) / 3.6e6).filter(Number.isFinite);
    sampleAgeH = ages.length ? ages.reduce((a, x) => a + x, 0) / ages.length : null;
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
    perHour, lastLaunchMin,
    today: { counted: clean.length, capped: today.length >= 40, volume, up, best: best && { symbol: best.symbol, mint: best.mint, image: best.image, change24h: best.change24h, liquidity: best.liquidity, volume24h: best.volume24h },
      top: clean.slice(0, 5).map((r) => ({ symbol: r.symbol, mint: r.mint, image: r.image, change24h: r.change24h, volume24h: r.volume24h })) },
    life: { sample: sample.length, alive, graduated, ageH: sampleAgeH },
  };
}

export async function launchpads() {
  const list = (await Promise.all(LAUNCHPADS.map((lp) => one(lp).catch(() => null)))).filter((x): x is NonNullable<Awaited<ReturnType<typeof one>>> => !!x);
  if (!list.length) throw new Error("CoinGecko launchpad data is unavailable right now (megafilter needs the Analyst plan)");
  const total = list.reduce((a, l) => a + l.today.volume, 0);
  const out = list.map((l) => ({ ...l, share: total ? (l.today.volume / total) * 100 : 0 })).sort((a, b) => b.today.volume - a.today.volume);
  return { launchpads: out, totalVolume: total, aliveRule: ALIVE_H1_USD, at: new Date().toISOString() };
}
