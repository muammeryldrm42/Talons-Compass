// Public companies holding SOL, from CoinGecko's public treasury endpoints.
import { cg, cgMemo } from "@/lib/cg";

export interface TreasuryCompany {
  id: string | null;          // CoinGecko entity id
  name: string;
  symbol: string | null;
  country: string | null;
  sol: number;                // SOL held
  supplyPct: number;          // share of SOL supply
  valueUsd: number;           // current value of the SOL
  costUsd: number | null;     // total entry value, null when not disclosed
  avgEntry: number | null;    // USD per SOL, null when not disclosed
  pnlUsd: number | null;
  pnlPct: number | null;
  mNav: number | null;        // company market value / crypto holdings value
  solShareOfTreasury: number | null; // % of the company's crypto treasury that is SOL
  website: string | null;
  twitter: string | null;
}

const pos = (v: unknown): number | null => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };
const fin = (v: unknown): number | null => { const n = Number(v); return Number.isFinite(n) ? n : null; };

async function entityIds(): Promise<{ bySymbol: Map<string, string>; byName: Map<string, string> }> {
  const all = await cgMemo<any[]>(`/entities/list?entity_type=company&per_page=250&page=1`, 6 * 3600 * 1000).catch(() => [] as any[]);
  let list = all || [];
  // More than one page of companies: fetch the rest
  for (let p = 2; list.length === 250 * (p - 1) && p <= 6; p++) {
    const more = await cgMemo<any[]>(`/entities/list?entity_type=company&per_page=250&page=${p}`, 6 * 3600 * 1000).catch(() => [] as any[]);
    list = list.concat(more || []);
  }
  const bySymbol = new Map<string, string>();
  const byName = new Map<string, string>();
  for (const e of list) {
    if (e?.symbol) bySymbol.set(String(e.symbol).toUpperCase(), e.id);
    if (e?.name) byName.set(String(e.name).toLowerCase(), e.id);
  }
  return { bySymbol, byName };
}

export async function solTreasuries() {
  const [j, ids] = await Promise.all([
    cg<any>(`/companies/public_treasury/solana?per_page=250&page=1`, 3600),
    entityIds(),
  ]);
  const base: any[] = j?.companies || [];
  const rows: TreasuryCompany[] = base.map((c) => {
    const id = (c.symbol && ids.bySymbol.get(String(c.symbol).toUpperCase())) || ids.byName.get(String(c.name || "").toLowerCase()) || null;
    const sol = fin(c.total_holdings) ?? 0;
    const value = fin(c.total_current_value_usd) ?? 0;
    const cost = pos(c.total_entry_value_usd);
    return {
      id, name: String(c.name || ""), symbol: c.symbol || null, country: c.country || null,
      sol, supplyPct: fin(c.percentage_of_total_supply) ?? 0, valueUsd: value,
      costUsd: cost, avgEntry: cost && sol ? cost / sol : null,
      pnlUsd: cost ? value - cost : null, pnlPct: cost ? ((value - cost) / cost) * 100 : null,
      mNav: null, solShareOfTreasury: null, website: null, twitter: null,
    };
  });

  // Entity details add mNAV, the company's own average entry and links
  let i = 0;
  const worker = async () => {
    while (i < rows.length) {
      const r = rows[i++];
      if (!r.id) continue;
      try {
        const e = await cg<any>(`/public_treasury/${r.id}`, 3600);
        const h = (e?.holdings || []).find((x: any) => x?.coin_id === "solana");
        r.mNav = pos(e?.m_nav);
        r.website = typeof e?.website_url === "string" && /^https:\/\//.test(e.website_url) ? e.website_url : null;
        r.twitter = typeof e?.twitter_screen_name === "string" && /^[A-Za-z0-9_]{1,30}$/.test(e.twitter_screen_name) ? e.twitter_screen_name : null;
        if (h) {
          r.solShareOfTreasury = fin(h.entity_value_usd_percentage);
          const cost = pos(h.total_entry_value_usd);
          if (cost && !r.costUsd) {
            r.costUsd = cost;
            r.avgEntry = pos(h.average_entry_value_usd) ?? (r.sol ? cost / r.sol : null);
            r.pnlUsd = r.valueUsd - cost;
            r.pnlPct = ((r.valueUsd - cost) / cost) * 100;
          } else if (cost) {
            r.avgEntry = pos(h.average_entry_value_usd) ?? r.avgEntry;
          }
        }
      } catch { /* keep the list row */ }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));

  const totalSol = fin(j?.total_holdings) ?? rows.reduce((a, r) => a + r.sol, 0);
  const totalValue = fin(j?.total_value_usd) ?? rows.reduce((a, r) => a + r.valueUsd, 0);
  const known = rows.filter((r) => r.costUsd);
  const knownCost = known.reduce((a, r) => a + (r.costUsd || 0), 0);
  const knownValue = known.reduce((a, r) => a + r.valueUsd, 0);
  return {
    companies: rows,
    totals: {
      sol: totalSol,
      valueUsd: totalValue,
      solPrice: totalSol ? totalValue / totalSol : null,
      supplyPct: rows.reduce((a, r) => a + r.supplyPct, 0),
      marketCapDominance: fin(j?.market_cap_dominance),
      knownCount: known.length,
      knownCost, knownValue,
      knownPnlUsd: known.length ? knownValue - knownCost : null,
      knownPnlPct: knownCost ? ((knownValue - knownCost) / knownCost) * 100 : null,
    },
  };
}

// One company's SOL purchases and sales, newest first
export async function treasuryTransactions(id: string) {
  const j = await cg<any>(`/public_treasury/${encodeURIComponent(id)}/transaction_history?coin_ids=solana&per_page=100`, 3600);
  return ((j?.transactions || []) as any[])
    .filter((t) => t?.coin_id === "solana")
    .map((t) => ({
      date: Number(t.date) || null,
      type: String(t.type || ""),
      change: fin(t.holding_net_change),
      valueUsd: pos(t.transaction_value_usd),
      balance: fin(t.holding_balance),
      avgEntry: pos(t.average_entry_value_usd),
      source: typeof t.source_url === "string" && /^https:\/\//.test(t.source_url) ? t.source_url : null,
    }))
    .sort((a, b) => (b.date || 0) - (a.date || 0));
}

// SOL held by all listed companies over time (each company carried forward
// between its reports), plus the SOL price
export async function treasuryHistory(ids: string[]) {
  const charts: { id: string; pts: [number, number][] }[] = [];
  let i = 0;
  const worker = async () => {
    while (i < ids.length) {
      const id = ids[i++];
      let pts: [number, number][] = [];
      try {
        const h = await cg<any>(`/public_treasury/${encodeURIComponent(id)}/solana/holding_chart?days=max`, 6 * 3600);
        pts = ((h?.holdings || []) as any[])
          .map((p) => [Number(p[0]), Number(p[1])] as [number, number])
          .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
      } catch { /* fall back to the balances in the transaction history */ }
      if (!pts.length) {
        try {
          pts = (await treasuryTransactions(id))
            .filter((t) => t.date && t.balance !== null)
            .map((t) => [t.date as number, t.balance as number] as [number, number]);
        } catch { /* skip this company */ }
      }
      pts.sort((a, b) => a[0] - b[0]);
      if (pts.length) charts.push({ id, pts });
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  const DAY = 86_400_000;
  const days = new Set<number>();
  for (const c of charts) for (const p of c.pts) days.add(Math.floor(p[0] / DAY) * DAY);
  const sorted = Array.from(days).sort((a, b) => a - b);
  const total: [number, number][] = [];
  const idx = charts.map(() => 0);
  const last = charts.map(() => 0);
  for (const d of sorted) {
    let sum = 0;
    charts.forEach((c, k) => {
      while (idx[k] < c.pts.length && Math.floor(c.pts[idx[k]][0] / DAY) * DAY <= d) { last[k] = c.pts[idx[k]][1]; idx[k]++; }
      sum += last[k];
    });
    total.push([d, sum]);
  }
  let price: [number, number][] = [];
  try {
    const mc = await cg<any>(`/coins/solana/market_chart?vs_currency=usd&days=730&interval=daily`, 3600);
    price = ((mc?.prices || []) as any[]).map((p) => [Number(p[0]), Number(p[1])] as [number, number]).filter((p) => p[1] > 0);
  } catch { /* chart shows holdings only */ }
  return { holdings: total, price, companies: charts.length };
}
