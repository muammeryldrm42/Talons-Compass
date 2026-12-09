import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Holder growth | Talons Compass",
  description: "Solana tokens gaining or losing holders this week, with the Compass read. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
