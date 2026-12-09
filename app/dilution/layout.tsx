import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Supply and dilution | Talons Compass",
  description: "How much of each big Solana token's supply isn't circulating yet. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
