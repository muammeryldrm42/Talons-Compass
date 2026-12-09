import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Token video | Talons Compass",
  description: "A 15 second vertical video of any Solana token's chart, signals and read, for X and TikTok. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
