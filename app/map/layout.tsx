import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Solana map | Talons Compass",
  description: "A heat map of the biggest Solana tokens, colored by their Buy or Sell read. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
