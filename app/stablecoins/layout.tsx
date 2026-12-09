import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Stablecoin flows | Talons Compass",
  description: "Stablecoin money coming into or leaving Solana. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
