import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Multi chart | Talons Compass",
  description: "Up to four Solana charts side by side, each with its Compass read. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
