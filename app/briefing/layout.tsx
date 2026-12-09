import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Solana AI briefing | Talons Compass",
  description: "CoinGecko's AI insights and news on Solana, with a read on every token named. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
