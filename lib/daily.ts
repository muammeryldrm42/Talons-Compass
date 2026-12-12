// Compass Daily: one report built from every Compass tool, written by rules
// from the data of the moment. Each section is optional: a source that fails
// drops its section, not the report.
import { SECTORS } from "@/lib/sectors";
import { WSOL } from "@/lib/format";
import { cg } from "@/lib/cg";

const T = 0.15;
const dirOf = (s: number) => (s >= T ? "bullish" : s <= -T ? "bearish" : "neutral");
const LABEL: Record<string, string> = { bullish: "Buy", bearish: "Sell", neutral: "Neutral" };
const callOf = (o: any) => (o?.tfAvailable ? (o.strong ? `Strong ${LABEL[o.dir].toLowerCase()}` : LABEL[o.dir]) : null);

export const usd = (n: number) => {
  const a = Math.abs(n), s = n < 0 ? "-" : "";
  return a >= 1e9 ? `${s}$${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${s}$${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M` : a >= 1e3 ? `${s}$${(a / 1e3).toFixed(0)}K` : `${s}$${a.toFixed(0)}`;
};
const signed = (n: number) => `${n >= 0 ? "+" : "-"}${usd(Math.abs(n))}`;
const pct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(Math.abs(n) >= 10 ? 0 : 1)}%`;

// CoinGecko's Fear & Greed Index: "extreme_fear" -> "Extreme fear"
const moodLabel = (s: unknown) => { const t = String(s || "").replace(/_/g, " ").trim(); return t ? t[0].toUpperCase() + t.slice(1) : ""; };
const moodDir = (v: number) => (v >= 55 ? "greed" : v <= 45 ? "fear" : "neutral");

// Today's value from /global, the last 30 days from the history endpoint. Either one alone is enough
async function marketMood() {
  const [g, h] = await Promise.all([
    cg<any>(`/global`, 600).catch(() => null),
    cg<any>(`/global/fear_and_greed_chart?days=30`, 3600).catch(() => null),
  ]);
  const series = ((h?.fear_and_greed || []) as any[])
    .map((p) => ({ t: Number(p?.[0]), v: Number(p?.[1]), s: String(p?.[2] || "") }))
    .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.v) && p.v >= 0 && p.v <= 100)
    .sort((a, b) => a.t - b.t);
  const now = g?.data?.fear_and_greed_index;
  const nowV = Number(now?.value);
  const last = series[series.length - 1];
  const value = Number.isFinite(nowV) && nowV >= 0 && nowV <= 100 ? nowV : last?.v;
  if (value === undefined) return null;
  const sentiment = moodLabel(Number.isFinite(nowV) ? now?.sentiment : last?.s);
  // The reading closest to seven days before the latest point
  const ref = last ? last.t - 7 * 86400_000 : 0;
  const week = series.length > 1 ? series.reduce((b, p) => (Math.abs(p.t - ref) < Math.abs(b.t - ref) ? p : b)) : null;
  const weekAgo = week && last && last.t - week.t >= 5 * 86400_000 ? { value: week.v, sentiment: moodLabel(week.s) } : null;
  return { value: Math.round(value), sentiment, dir: moodDir(value), weekAgo, series: series.map((p) => p.v) };
}

async function get(origin: string, path: string): Promise<any | null> {
  try {
    const r = await fetch(`${origin}${path}`, { headers: { accept: "application/json" }, cache: "no-store" });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

export async function buildDaily(origin: string) {
  const [sol, sectors, gainers, losers, stables, treasury, briefing, mood] = await Promise.all([
    (async () => {
      const u = await get(origin, `/api/universe?mint=${WSOL}`);
      const t = u?.tokens?.[0];
      if (!t) return null;
      const d = await get(origin, `/api/direction?pool=${t.address}&mint=${WSOL}`);
      return { price: t.priceUsd as number, change24h: t.change24h as number, read: d?.overall?.tfAvailable ? d.overall : null };
    })(),
    Promise.all(SECTORS.map(async (s) => ({ s, d: await get(origin, `/api/scan?sector=${s.id}`) }))),
    get(origin, `/api/scan?list=gainers&limit=20`),
    get(origin, `/api/scan?list=losers&limit=20`),
    get(origin, `/api/stables`),
    get(origin, `/api/treasury`),
    get(origin, `/api/insights?feed=solana`),
    marketMood().catch(() => null),
  ]);

  // Sectors: average overall score of each sector's read tokens
  const sec = sectors.map(({ s, d }) => {
    if (!d?.tokens) return null;
    const reads = d.tokens.map((t: any) => d.reads?.[t.address]).filter((r: any) => r?.overall?.tfAvailable);
    if (!reads.length) return null;
    const avg = reads.reduce((a: number, r: any) => a + r.overall.score, 0) / reads.length;
    const best = d.tokens
      .map((t: any) => ({ t, r: d.reads?.[t.address] }))
      .filter((x: any) => x.r?.overall?.tfAvailable)
      .sort((a: any, b: any) => b.r.overall.score - a.r.overall.score)[0];
    return { id: s.id, label: s.label, avg, dir: dirOf(avg), read: reads.length, top: best ? { symbol: best.t.symbol, mint: best.t.mint, call: callOf(best.r.overall) } : null };
  }).filter(Boolean) as { id: string; label: string; avg: number; dir: string; read: number; top: { symbol: string; mint: string; call: string | null } | null }[];
  const up = sec.filter((s) => s.dir === "bullish").length;
  const down = sec.filter((s) => s.dir === "bearish").length;
  const leanDir = up > down && up > sec.length / 2 ? "bullish" : down > up && down > sec.length / 2 ? "bearish" : "split";

  // Movers with their reads
  const movers = (d: any) => (d?.tokens || []).slice(0, 5).map((t: any) => ({
    symbol: t.symbol, mint: t.mint, image: t.image || null, change: t.change24h as number, call: callOf(d.reads?.[t.address]?.overall), dir: d.reads?.[t.address]?.overall?.dir || null,
  }));
  const g = movers(gainers), l = movers(losers);

  // Stablecoins
  const st = stables?.totals ? {
    onSolana: stables.totals.onSolana as number, d1: stables.totals.d1 as number, d7: stables.totals.d7 as number, d30: stables.totals.d30 as number,
    movers: (stables.rows || []).filter((r: any) => r.d7 !== null).sort((a: any, b: any) => Math.abs(b.d7) - Math.abs(a.d7)).slice(0, 3).map((r: any) => ({ symbol: r.symbol, d7: r.d7 })),
  } : null;

  // Treasuries
  const tr = treasury?.totals ? {
    sol: treasury.totals.sol as number, valueUsd: treasury.totals.valueUsd as number, companies: (treasury.companies || []).length as number,
    knownCount: treasury.totals.knownCount as number, knownPnlUsd: treasury.totals.knownPnlUsd as number | null, knownPnlPct: treasury.totals.knownPnlPct as number | null,
    biggest: treasury.companies?.[0] ? { name: treasury.companies[0].name, sol: treasury.companies[0].sol } : null,
  } : null;

  // Insights
  const ins = (briefing?.insights || []).slice(0, 3).map((i: any) => ({ title: i.title, description: i.description, tokens: (i.related || []).filter((c: any) => c.solana).map((c: any) => ({ symbol: c.symbol, mint: c.mint })) }));

  // Plain-language lines
  const lines: { id: string; text: string }[] = [];
  const solCall = sol?.read ? callOf(sol.read) : null;
  let headline = "Solana today";
  if (sec.length) {
    const n = (k: number, w: string) => `${k} ${w}${k === 1 ? "" : "s"}`;
    const neutral = sec.length - up - down;
    headline = leanDir === "bullish" ? `Solana leans Buy today: ${up} of ${sec.length} sectors`
      : leanDir === "bearish" ? `Solana leans Sell today: ${down} of ${sec.length} sectors`
      : neutral > sec.length / 2 ? `Solana is mostly neutral today: ${neutral} of ${sec.length} sectors show no clear direction`
      : `Solana is split today: ${n(up, "sector")} ${up === 1 ? "leans" : "lean"} Buy, ${down} Sell`;
    if (solCall) headline += `, SOL reads ${solCall}`;
  } else if (solCall) headline = `SOL reads ${solCall} today`;
  if (sol) lines.push({ id: "sol", text: `SOL trades at $${sol.price.toFixed(2)} (${pct(sol.change24h)} in 24 hours)${solCall ? ` and the 270+ strategies read it ${solCall}` : ""}.` });
  if (mood) {
    const was = mood.weekAgo;
    const move = !was ? "" : was.value === mood.value ? `, the same as a week ago` : `, ${was.value < mood.value ? "up" : "down"} from ${was.value} (${was.sentiment}) a week ago`;
    lines.push({ id: "mood", text: `The crypto market's Fear & Greed Index reads ${mood.value} (${mood.sentiment})${move}.` });
  }
  if (sec.length) {
    const strongest = [...sec].sort((a, b) => b.avg - a.avg);
    const hi = strongest[0], lo = strongest[strongest.length - 1];
    lines.push({ id: "sectors", text: `Strongest sector: ${hi.label} (${LABEL[hi.dir]}, ${hi.avg >= 0 ? "+" : ""}${hi.avg.toFixed(2)})${hi.top ? `, led by ${hi.top.symbol}` : ""}. Weakest: ${lo.label} (${LABEL[lo.dir]}, ${lo.avg >= 0 ? "+" : ""}${lo.avg.toFixed(2)}).` });
  }
  if (g.length) {
    const top = g[0];
    const agree = g.filter((x: any) => x.dir === "bullish").length;
    lines.push({ id: "movers", text: `Top gainer: ${top.symbol} ${pct(top.change)}${top.call ? ` (Compass ${top.call})` : ""}. ${agree} of the top ${g.length} gainers still read Buy${l.length ? `; biggest drop: ${l[0].symbol} ${pct(l[0].change)}` : ""}.` });
  }
  if (st) {
    const m = st.movers[0];
    lines.push({ id: "stables", text: `${Math.abs(st.d7) < 1e6 ? "Stablecoin supply on Solana held flat this week" : st.d7 > 0 ? `${usd(st.d7)} of stablecoins came into Solana this week` : `${usd(-st.d7)} of stablecoins left Solana this week`}${m ? ` (${m.symbol} ${signed(m.d7)})` : ""}, ${usd(st.onSolana)} in total.` });
  }
  if (tr) {
    lines.push({ id: "treasuries", text: `${tr.companies} public companies hold ${(tr.sol / 1e6).toFixed(1)}M SOL worth ${usd(tr.valueUsd)}${tr.knownPnlPct !== null && tr.knownCount ? `; the ${tr.knownCount} that disclosed their cost are ${tr.knownPnlPct < 0 ? "down" : "up"} ${Math.abs(Math.round(tr.knownPnlPct))}%` : ""}.` });
  }
  if (ins.length) lines.push({ id: "insights", text: `In the news: ${ins[0].title}.` });

  return {
    date: new Date().toISOString(),
    headline,
    sol: sol ? { ...sol, call: solCall } : null,
    sectors: sec, lean: { up, down, total: sec.length, dir: leanDir },
    gainers: g, losers: l,
    stables: st, treasuries: tr, insights: ins,
    mood,
    lines,
  };
}

// The X thread: one tweet per section, each under 280 characters
export function thread(d: Awaited<ReturnType<typeof buildDaily>>, url: string): string[] {
  const day = new Date(d.date).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const cut = (s: string) => (s.length <= 280 ? s : s.slice(0, 277).replace(/\s+\S*$/, "") + "...");
  const t: string[] = [];
  t.push(cut(`Compass Daily, ${day}\n\n${d.headline}.\n\nThe Solana market in one read, built on CoinGecko data and 270+ trading strategies. Thread:`));
  for (const l of d.lines) t.push(cut(l.text));
  if (d.sectors.length) t.push(cut(`Sector reads:\n${d.sectors.map((s) => `${s.label}: ${LABEL[s.dir]} ${s.avg >= 0 ? "+" : ""}${s.avg.toFixed(2)}`).join("\n")}`));
  t.push(cut(`Full report, live reads and the Solana map: ${url}\n\nData by CoinGecko API. Not financial advice.`));
  return t;
}
