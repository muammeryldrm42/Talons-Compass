import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Most searched on CoinGecko | Talons Compass",
  description: "What people search on CoinGecko right now, next to the Compass read. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
