import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sectors | Talons Compass",
  description: "Every Solana sector with its Buy or Sell read, and the coins inside it. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
