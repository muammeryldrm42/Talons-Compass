import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Smart money | Talons Compass",
  description: "The most profitable wallets on a Solana token, and whether they still hold. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
