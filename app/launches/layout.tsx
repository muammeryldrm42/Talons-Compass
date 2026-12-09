import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Live launches | Talons Compass",
  description: "Every new Solana token the moment it launches, checked for rug signs as it trades. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
