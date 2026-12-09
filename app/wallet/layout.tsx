import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Wallet read | Talons Compass",
  description: "Paste a Solana wallet and see the Buy or Sell read on every token it holds. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
