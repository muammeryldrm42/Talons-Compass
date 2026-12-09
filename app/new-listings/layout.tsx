import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "New on CoinGecko | Talons Compass",
  description: "Solana tokens CoinGecko listed this week, with safety checks and the Compass read. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
