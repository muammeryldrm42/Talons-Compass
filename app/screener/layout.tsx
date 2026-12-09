import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Screener | Talons Compass",
  description: "Filter Solana pools by liquidity, volume, FDV, pool age and price change, with the Compass read. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
