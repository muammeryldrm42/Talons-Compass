import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Check before buying | Talons Compass",
  description: "Paste a contract and your trade size: one report on safety, holders, price impact and the read. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
