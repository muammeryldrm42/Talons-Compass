// Screener filters: the URL keys, how they map to CoinGecko's megafilter, and
// the presets. Shared by the page and the API.
export interface NumField { key: string; param: string; label: string; unit: "usd" | "pct" | "hours" | "count"; group: string }

export const NUM_FIELDS: NumField[] = [
  { key: "liqMin", param: "reserve_in_usd_min", label: "Min", unit: "usd", group: "Liquidity" },
  { key: "liqMax", param: "reserve_in_usd_max", label: "Max", unit: "usd", group: "Liquidity" },
  { key: "volMin", param: "h24_volume_usd_min", label: "Min", unit: "usd", group: "24h volume" },
  { key: "volMax", param: "h24_volume_usd_max", label: "Max", unit: "usd", group: "24h volume" },
  { key: "fdvMin", param: "fdv_usd_min", label: "Min", unit: "usd", group: "FDV" },
  { key: "fdvMax", param: "fdv_usd_max", label: "Max", unit: "usd", group: "FDV" },
  { key: "ageMin", param: "pool_created_hour_min", label: "Min", unit: "hours", group: "Pool age (hours)" },
  { key: "ageMax", param: "pool_created_hour_max", label: "Max", unit: "hours", group: "Pool age (hours)" },
  { key: "chgMin", param: "price_change_percentage_min", label: "Min", unit: "pct", group: "24h price change (%)" },
  { key: "chgMax", param: "price_change_percentage_max", label: "Max", unit: "pct", group: "24h price change (%)" },
  { key: "holdersMin", param: "holder_count_min", label: "Min holders", unit: "count", group: "Holders" },
  { key: "top10Max", param: "top_10_holders_percentage_max", label: "Top 10 max %", unit: "pct", group: "Holders" },
];

export const CHECKS = [
  { key: "gt", param: "good_gt_score", label: "GeckoTerminal score 75+" },
  { key: "cg", param: "on_coingecko", label: "Listed on CoinGecko" },
  { key: "social", param: "has_social", label: "Has social links" },
] as const;

export const SORTS = [
  { key: "h24_trending", label: "Trending (24h)" },
  { key: "h6_trending", label: "Trending (6h)" },
  { key: "h1_trending", label: "Trending (1h)" },
  { key: "h24_volume_usd_desc", label: "Highest volume" },
  { key: "reserve_in_usd_desc", label: "Deepest liquidity" },
  { key: "h24_price_change_percentage_desc", label: "Biggest gain" },
  { key: "h24_price_change_percentage_asc", label: "Biggest drop" },
  { key: "h24_tx_count_desc", label: "Most trades" },
  { key: "pool_created_at_desc", label: "Newest pools" },
] as const;

export const READS = [
  { key: "any", label: "Any read" },
  { key: "buy", label: "Buy" },
  { key: "strongbuy", label: "Strong buy" },
  { key: "sell", label: "Sell" },
  { key: "strongsell", label: "Strong sell" },
] as const;

export type Filters = Record<string, string>;

export const DEFAULTS: Filters = { liqMin: "100000", volMin: "100000", sort: "h24_trending", read: "any", risky: "hide" };

export const PRESETS: { label: string; note: string; f: Filters }[] = [
  { label: "Fresh pools", note: "Under 24 hours old, $50K+ liquidity, GeckoTerminal score 75+", f: { ageMax: "24", liqMin: "50000", volMin: "50000", gt: "1", sort: "pool_created_at_desc", read: "any", risky: "hide" } },
  { label: "Established", note: "Listed on CoinGecko, $1M+ liquidity", f: { liqMin: "1000000", volMin: "250000", cg: "1", sort: "h24_volume_usd_desc", read: "any", risky: "hide" } },
  { label: "Momentum", note: "Up 10%+ in 24h on $500K+ volume, 3+ days old, Buy reads only", f: { chgMin: "10", volMin: "500000", liqMin: "100000", ageMin: "72", sort: "h24_price_change_percentage_desc", read: "buy", risky: "hide" } },
  { label: "Oversold", note: "Down 15%+ in 24h on $250K+ volume", f: { chgMax: "-15", volMin: "250000", liqMin: "100000", sort: "h24_price_change_percentage_asc", read: "any", risky: "hide" } },
];

// Only these keys reach CoinGecko, and only as plain numbers
export function toMegafilter(f: Filters, page: number): string {
  const q = new URLSearchParams({ networks: "solana", include: "base_token", page: String(page) });
  for (const n of NUM_FIELDS) {
    const v = f[n.key];
    if (v !== undefined && v !== "" && /^-?\d+(\.\d+)?$/.test(v)) q.set(n.param, v);
  }
  // CoinGecko reads a missing minimum change as 0, which would hide every falling pool
  // ("down 15% or more" became 0 to -15 and was refused). A price can't fall more than 100%.
  if (q.has("price_change_percentage_max") && !q.has("price_change_percentage_min")) q.set("price_change_percentage_min", "-100");
  const checks = CHECKS.filter((c) => f[c.key] === "1").map((c) => c.param);
  if (checks.length) q.set("checks", checks.join(","));
  const sort = SORTS.find((s) => s.key === f.sort)?.key || "h24_trending";
  q.set("sort", sort);
  return q.toString();
}
