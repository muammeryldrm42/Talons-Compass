import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Watchlist | Talons Compass",
  description: "Your Solana tokens in one list, each with its Buy or Sell read on four timeframes. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
