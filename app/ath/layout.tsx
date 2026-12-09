import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Distance from all-time high | Talons Compass",
  description: "How far big Solana tokens are from their all-time high. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
