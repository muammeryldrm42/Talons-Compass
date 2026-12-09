import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Futures on Solana tokens | Talons Compass",
  description: "Open interest and funding on Solana tokens, and when the crowd bets against the chart. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
