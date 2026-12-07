// CoinGecko AI-generated coin insights and news (Analyst plan and up).
import { cg, cgMemo, WSOL_MINT } from "@/lib/cg";

interface CoinMeta { id: string; symbol: string; name: string; mint: string | null; solanaOnly: boolean } // solanaOnly: home chain is Solana

const https = (u: unknown) => (typeof u === "string" && /^https:\/\//.test(u) ? u : null);
const text = (v: unknown, max: number) => {
  if (typeof v !== "string") return "";
  const s = v.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, s.lastIndexOf(" ", max - 3)).replace(/[\s.,;:]+$/, "") + "..." : s;
};

// coins/list with platforms, indexed both ways
export async function coinIndex() {
  const all = await cgMemo<any[]>(`/coins/list?include_platform=true`, 6 * 3600 * 1000);
  const byId = new Map<string, CoinMeta>();
  const byMint = new Map<string, string>();
  for (const c of all || []) {
    const p = c?.platforms || {};
    const mint = typeof p.solana === "string" && p.solana ? p.solana : null;
    const keys = Object.keys(p).filter((k) => p[k]);
    const meta: CoinMeta = { id: c.id, symbol: String(c.symbol || "").toUpperCase(), name: String(c.name || ""), mint, solanaOnly: !!mint && keys[0] === "solana" };
    byId.set(c.id, meta);
    if (mint && !byMint.has(mint)) byMint.set(mint, c.id);
  }
  // SOL itself trades as wrapped SOL in pools
  const sol = byId.get("solana");
  if (sol) { sol.mint = WSOL_MINT; sol.solanaOnly = true; byMint.set(WSOL_MINT, "solana"); }
  return { byId, byMint };
}

// A Solana-native coin listed on CoinGecko for this symbol (home chain Solana), best ranked first
export async function nativeCoinsForSymbol(symbol: string): Promise<{ id: string; mint: string }[]> {
  const { byId } = await coinIndex();
  const j = await cg<any>(`/search?query=${encodeURIComponent(symbol.slice(0, 20))}`, 3600);
  const want = symbol.replace(/^\$/, "").toLowerCase();
  return ((j?.coins || []) as any[])
    .filter((c) => String(c.symbol || "").toLowerCase() === want)
    .sort((a, b) => (a.market_cap_rank ?? 1e9) - (b.market_cap_rank ?? 1e9))
    .map((c) => byId.get(c.id))
    .filter((m): m is CoinMeta => !!m && !!m.mint && m.solanaOnly)
    .map((m) => ({ id: m.id, mint: m.mint! }));
}

export async function coinIdForMint(mint: string): Promise<string | null> {
  const { byMint } = await coinIndex();
  return byMint.get(mint) || null;
}

function normInsight(x: any) {
  return {
    title: text(x?.title, 160), description: text(x?.description, 600),
    coins: Array.isArray(x?.related_coin_ids) ? x.related_coin_ids.filter((i: unknown) => typeof i === "string").slice(0, 8) as string[] : [],
    postedAt: typeof x?.posted_at === "string" ? x.posted_at : null,
  };
}
function normNews(x: any) {
  return {
    title: text(x?.title, 180), url: https(x?.url), image: https(x?.image), author: text(x?.author, 60),
    source: text(x?.source_name, 60), type: x?.type === "guide" || x?.type === "guides" ? "guide" : "news",
    coins: Array.isArray(x?.related_coin_ids) ? x.related_coin_ids.filter((i: unknown) => typeof i === "string").slice(0, 8) as string[] : [],
    postedAt: typeof x?.posted_at === "string" ? x.posted_at : null,
  };
}
const list = (j: any): any[] => (Array.isArray(j) ? j : Array.isArray(j?.data) ? j.data : []);

// One coin: its AI insights and its news and guides
export async function coinInsights(mint: string) {
  const id = await coinIdForMint(mint);
  if (!id) return { coinId: null, insights: [], news: [] };
  const [ins, news] = await Promise.all([
    cg<any>(`/insights?coin_id=${encodeURIComponent(id)}&per_page=10`, 900).catch(() => null),
    cg<any>(`/news?coin_id=${encodeURIComponent(id)}&per_page=10&type=all`, 900).catch(() => null),
  ]);
  return {
    coinId: id,
    insights: list(ins).map(normInsight).filter((i) => i.title),
    news: list(news).map(normNews).filter((n) => n.title && n.url),
    partial: ins === null || news === null,
  };
}

// The Solana briefing: insights about SOL or tokens native to Solana (CoinGecko
// lists a coin's home chain first), and Solana news. Coins bridged in from other
// chains, like USDC, are left out.
export async function solanaBriefing() {
  const { byId } = await coinIndex();
  const pages = await Promise.all([1, 2, 3, 4, 5].map((p) => cg<any>(`/insights?per_page=20&page=${p}`, 900).catch(() => null)));
  const news = await cg<any>(`/news?coin_id=solana&per_page=20&type=news`, 900).catch(() => null);
  if (pages.every((p) => p === null) && news === null) throw new Error("CoinGecko insights and news are unavailable (Analyst plan or higher needed)");
  const solOnly = (id: string) => id === "solana" || id === "wrapped-solana" || !!byId.get(id)?.solanaOnly;
  const seen = new Set<string>();
  const insights = pages.flatMap(list).map(normInsight)
    .filter((i) => i.title && i.coins.some(solOnly) && !seen.has(i.title) && seen.add(i.title))
    .slice(0, 30);
  const coin = (id: string) => {
    const m = byId.get(id);
    return m ? { id, symbol: m.symbol, name: m.name, mint: m.mint, solana: solOnly(id) } : { id, symbol: id.toUpperCase(), name: id, mint: null, solana: false };
  };
  return {
    insights: insights.map((i) => ({ ...i, related: i.coins.map(coin).filter((c) => c.id !== "wrapped-solana") })),
    news: list(news).map(normNews).filter((n) => n.title && n.url).slice(0, 20),
    scanned: pages.flatMap(list).length,
    partial: pages.some((p) => p === null) || news === null,
  };
}
