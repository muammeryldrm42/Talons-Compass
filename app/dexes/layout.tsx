import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Solana DEX share | Talons Compass",
  description: "Which Solana DEX gets the volume, and who is gaining now. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
