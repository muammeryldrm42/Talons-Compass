// Leverage on Solana tokens: open interest, its change and funding, from CoinGecko's
// derivatives data aggregated per underlying coin across exchanges.
import { cg, isStable } from "@/lib/cg";
import { coinIndex, coinIdForMint } from "@/lib/insights";
import { isWrapper } from "@/lib/universe";

const num = (v: unknown): number | null => { const n = Number(v); return v === null || v === undefined || v === "" || !Number.isFinite(n) ? null : n; };
import { CROWDED_LONG, CROWDED_SHORT, OI_SURGE } from "@/lib/futuresNote";

export interface Fut {
  id: string; symbol: string; name: string; mint: string | null; price: number | null; change24h: number | null;
  openInterest: number; oiChange1h: number | null; oiChange24h: number | null; funding: number | null; volume: number | null;
}

// CoinGecko doesn't say whether funding is a percent or a fraction; typical
// funding is around 0.01%, so a list whose middle value is under 0.002 is a fraction
function fundingScale(list: (number | null)[]): number {
  const v = list.filter((x): x is number => x !== null && x !== 0).map(Math.abs).sort((a, b) => a - b);
  if (!v.length) return 1;
  return v[Math.floor(v.length / 2)] < 0.002 ? 100 : 1;
}

function rows(raw: any[], mintOf: (id: string) => string | null): Fut[] {
  const scale = fundingScale(raw.map((r) => num(r?.funding_rate)));
  return raw
    .filter((r) => r && r.underlying_type !== "rwa" && (num(r.open_interest) ?? 0) > 0)
    .map((r) => ({
      id: String(r.id), symbol: String(r.symbol || "").toUpperCase(), name: String(r.name || ""), mint: mintOf(String(r.id)),
      price: num(r.current_price), change24h: num(r.price_change_percentage_24h),
      openInterest: num(r.open_interest) ?? 0, oiChange1h: num(r.open_interest_change_percentage_1h), oiChange24h: num(r.open_interest_change_percentage_24h),
      funding: num(r.funding_rate) === null ? null : num(r.funding_rate)! * scale, volume: num(r.total_volume),
    }));
}

export async function solanaFutures() {
  const [{ byId }, markets] = await Promise.all([
    coinIndex(),
    cg<any[]>(`/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=250&page=1`, 1800),
  ]);
  // Solana-native coins only, plus SOL itself
  const ids = ["solana", ...(markets || [])
    .filter((c) => { const m = byId.get(c.id); return m?.mint && m.solanaOnly && !isStable(String(c.symbol || ""), m.mint) && !isWrapper(String(c.symbol || "")); })
    .map((c) => String(c.id))].slice(0, 250);
  const raw = await cg<any[]>(`/derivatives/underlyings?coin_ids=${ids.join(",")}&underlying_type=coin&order=open_interest_desc&per_page=250`, 300);
  const list = rows(Array.isArray(raw) ? raw : [], (id) => (id === "solana" ? "So11111111111111111111111111111111111111112" : byId.get(id)?.mint || null));
  return { tokens: list, thresholds: { crowdedLong: CROWDED_LONG, crowdedShort: CROWDED_SHORT, oiSurge: OI_SURGE }, at: new Date().toISOString() };
}

// One token, for its page
export async function tokenFutures(mint: string) {
  const id = mint === "So11111111111111111111111111111111111111112" ? "solana" : await coinIdForMint(mint);
  if (!id) return { found: false as const };
  const raw = await cg<any[]>(`/derivatives/underlyings?coin_ids=${encodeURIComponent(id)}&underlying_type=coin`, 300).catch(() => []);
  const r = rows(Array.isArray(raw) ? raw : [], () => mint).find((x) => x.id === id);
  return r ? { found: true as const, ...r } : { found: false as const };
}
