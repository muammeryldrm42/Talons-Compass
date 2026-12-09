import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Compass Daily | Talons Compass",
  description: "Today's Solana market in one report, with an X thread and a share image. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
