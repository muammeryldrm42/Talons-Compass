export interface Token {
  address: string;   // pool address
  name: string;
  symbol: string;
  mint: string;
  dex: string;
  priceUsd: number;
  change24h: number;
  volume24h: number;
  liquidity: number;
  stockName?: string;
  risks?: string[];
  image?: string | null;
  createdAt?: string | null;
  marketCap?: number | null;
  fdv?: number | null;
}

// Market cap when CoinGecko has it, otherwise the fully diluted value, labeled as what it is
export function capOf(t: { priceUsd: number; marketCap?: number | null; fdv?: number | null }): { label: "Market cap" | "FDV"; short: "MC" | "FDV"; value: number; factor: number } | null {
  if (!(t.priceUsd > 0)) return null;
  if (t.marketCap && t.marketCap > 0) return { label: "Market cap", short: "MC", value: t.marketCap, factor: t.marketCap / t.priceUsd };
  if (t.fdv && t.fdv > 0) return { label: "FDV", short: "FDV", value: t.fdv, factor: t.fdv / t.priceUsd };
  return null;
}

export const WSOL = "So11111111111111111111111111111111111111112";

export const fmtUsd = (n: number) => {
  if (!n) return "-";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
};

export const fmtPrice = (p: number) => {
  if (!p) return "-";
  if (p >= 1) return `$${p.toLocaleString("en-US", { maximumFractionDigits: p >= 1000 ? 0 : 2 })}`;
  const d = Math.min(10, Math.max(4, -Math.floor(Math.log10(p)) + 3));
  return `$${p.toFixed(d)}`;
};

export const fmtPct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;

export function jupLink(mint: string, buy = true) {
  if (!mint || mint === WSOL) return buy ? "https://jup.ag/swap/USDC-SOL" : "https://jup.ag/swap/SOL-USDC";
  return buy ? `https://jup.ag/swap/SOL-${mint}` : `https://jup.ag/swap/${mint}-SOL`;
}

export const chartLink = (pool: string) => `https://www.geckoterminal.com/solana/pools/${pool}`;
