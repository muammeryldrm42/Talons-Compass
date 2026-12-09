import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Meme machine | Talons Compass",
  description: "Today's Solana market as memes, every number live from CoinGecko. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
